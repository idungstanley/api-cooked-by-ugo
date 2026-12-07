import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dish } from '../src/modules/catalog/catalog.model.js'
import { markPopularDishes } from '../src/modules/catalog/popular.js'
import { Order } from '../src/modules/orders/orders.model.js'
import { sendEmail } from '../src/services/email.js'
import { app, placeOrder, resetDb, startDb, stopDb } from './helpers.js'

vi.mock('../src/services/email.js', async (original) => ({
  ...(await original<typeof import('../src/services/email.js')>()),
  sendEmail: vi.fn(),
}))
vi.mock('../src/config/env.js', async (original) => {
  const actual = await original<typeof import('../src/config/env.js')>()
  return { ...actual, env: { ...actual.env, KITCHEN_EMAIL: 'kitchen@cookedbyugo.com' } }
})

beforeAll(startDb)
afterAll(stopDb)
beforeEach(async () => {
  vi.mocked(sendEmail).mockClear()
  await resetDb()
})

const JOLLOF = 'party-jollof-rice'
const badgesOf = async (id: string) => (await Dish.findById(id))?.badges ?? []

describe('automatic Popular badge', () => {
  it('marks a dish Popular once it is in more than two real orders', async () => {
    await Dish.updateMany({}, { $set: { badges: [] } })
    const first = await placeOrder()
    await placeOrder()
    // A cancelled order does not count, so two real orders are not enough.
    await Order.updateOne({ _id: first.order.id }, { status: 'cancelled' })
    await placeOrder()
    await markPopularDishes([JOLLOF])
    expect(await badgesOf(JOLLOF)).toEqual([])

    // The third real order adds the badge by itself.
    await placeOrder()
    await vi.waitFor(async () => expect(await badgesOf(JOLLOF)).toEqual(['Popular']))
  })

  it('keeps other badges and never adds Popular twice', async () => {
    await Dish.updateMany({}, { $set: { badges: [] } })
    await Dish.updateOne({ _id: JOLLOF }, { badges: ['Spicy'] })
    for (let i = 0; i < 3; i += 1) await placeOrder()
    await markPopularDishes()
    await markPopularDishes()
    expect(await badgesOf(JOLLOF)).toEqual(['Spicy', 'Popular'])
  })
})

describe('new review email', () => {
  it('emails the kitchen a preview of the review', async () => {
    const { order, trackingKey } = await placeOrder()
    await Order.updateOne({ _id: order.id }, { status: 'delivered' })
    await request(app)
      .post(`/api/public/orders/${order.id}/review`)
      .query({ key: trackingKey })
      .send({ rating: 4, comment: 'Lovely <b>jollof</b>', likedItems: ['Party Jollof Rice'] })
      .expect(201)

    const emails = vi.mocked(sendEmail).mock.calls.map(([email]) => email)
    const reviewEmails = emails.filter(({ subject }) => subject.includes('review'))
    expect(reviewEmails).toHaveLength(1)
    const email = reviewEmails[0]
    expect(email?.to).toBe('kitchen@cookedbyugo.com')
    expect(email?.subject).toBe('New 4★ review from Test C')
    expect(email?.html).toContain('Someone has reviewed your store')
    expect(email?.html).toContain('Lovely &lt;b&gt;jollof&lt;/b&gt;')
    expect(email?.html).toContain('Party Jollof Rice')
    expect(email?.html).toContain('/reviews')
  })
})
