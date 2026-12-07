import webPush from 'web-push'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { PushSubscription } from '../src/modules/push/push.model.js'
import { notifyOrderStaff } from '../src/modules/push/push.service.js'
import { resetDb, signIn, startDb, stopDb } from './helpers.js'

vi.mock('web-push', async (original) => {
  const actual = (await original()) as { default: typeof webPush }
  return {
    default: {
      ...actual.default,
      sendNotification: vi.fn().mockResolvedValue({ statusCode: 201 }),
    },
  }
})

beforeAll(startDb)
afterAll(stopDb)
beforeEach(async () => {
  vi.mocked(webPush.sendNotification).mockClear()
  await resetDb()
})

const device = (name: string) => ({
  endpoint: `https://push.example.com/${name}`,
  keys: { p256dh: 'key', auth: 'secret' },
})

const message = { title: 'New order', body: 'Test', url: '/orders', tag: 'order' }

describe('order alerts on staff devices', () => {
  it('gives a stable key and saves devices for staff who see orders', async () => {
    const owner = await signIn('owner@test.com')
    const first = (await owner.get('/api/push/key').expect(200)).body.publicKey
    const second = (await owner.get('/api/push/key').expect(200)).body.publicKey
    expect(first).toBe(second)

    await owner.post('/api/push/subscriptions').send(device('owner-phone')).expect(201)
    // Saving again updates the same device instead of adding another.
    await owner.post('/api/push/subscriptions').send(device('owner-phone')).expect(201)
    expect(await PushSubscription.countDocuments()).toBe(1)

    const rider = await signIn('rider@test.com')
    await rider.post('/api/push/subscriptions').send(device('rider-phone')).expect(403)
  })

  it('notifies kitchen and owner devices, and forgets devices that are gone', async () => {
    const owner = await signIn('owner@test.com')
    const kitchen = await signIn('kitchen@test.com')
    await owner.post('/api/push/subscriptions').send(device('owner-phone')).expect(201)
    await kitchen.post('/api/push/subscriptions').send(device('kitchen-tablet')).expect(201)

    vi.mocked(webPush.sendNotification)
      .mockResolvedValueOnce({ statusCode: 201, body: '', headers: {} })
      .mockRejectedValueOnce(Object.assign(new Error('Gone'), { statusCode: 410 }))
    await notifyOrderStaff(message)

    expect(webPush.sendNotification).toHaveBeenCalledTimes(2)
    expect(await PushSubscription.countDocuments()).toBe(1)
  })

  it('removes a device when alerts are turned off', async () => {
    const owner = await signIn('owner@test.com')
    await owner.post('/api/push/subscriptions').send(device('owner-phone')).expect(201)
    await owner
      .post('/api/push/subscriptions/remove')
      .send({ endpoint: device('owner-phone').endpoint })
      .expect(204)
    expect(await PushSubscription.countDocuments()).toBe(0)
  })
})
