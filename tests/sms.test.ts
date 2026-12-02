import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { smsNewOrder } from '../src/modules/orders/orders.emails.js'
import type { OrderDoc } from '../src/modules/orders/orders.model.js'
import { sendSms } from '../src/services/sms.js'
import { resetDb, signIn, startDb, stopDb } from './helpers.js'

vi.mock('../src/services/sms.js', () => ({ sendSms: vi.fn() }))

beforeAll(startDb)
afterAll(stopDb)
beforeEach(async () => {
  vi.mocked(sendSms).mockClear()
  await resetDb()
})

const order = {
  _id: 'order-1',
  number: 'UGO-1012',
  total: 2697,
  items: [{ quantity: 2 }, { quantity: 1 }],
  paymentMethod: 'card',
  customerName: 'Ada Obi',
  postcode: 'NE1 6EE',
  allergyNote: 'Peanuts',
  etaMinutes: 60,
  createdAt: new Date('2026-12-02T18:00:00Z'),
} as unknown as OrderDoc

describe('new order texts', () => {
  it('texts each staff phone with the order, allergy and a link', () => {
    smsNewOrder(order, ['+44 7400 654321', '+44 7400 123456'])
    expect(sendSms).toHaveBeenCalledTimes(2)
    const text = vi.mocked(sendSms).mock.calls[0]?.[1] ?? ''
    expect(text).toContain('New order UGO-1012: £26.97, 3 items. Paid by card.')
    expect(text).toContain('Ada Obi, NE1 6EE. Arrives ~Wed 19:00.')
    expect(text).toContain('ALLERGY: Peanuts')
    expect(text).toContain('/orders/order-1')
  })

  it('sends nothing when no phones are set', () => {
    smsNewOrder(order, [])
    expect(sendSms).not.toHaveBeenCalled()
  })

  it('saves staff phones in the international format', async () => {
    const owner = await signIn('owner@test.com')
    const { body: current } = await owner.get('/api/settings').expect(200)
    const input = {
      hours: current.hours,
      closures: [],
      kitchenPostcode: current.kitchen.postcode,
      deliveryRadii: current.deliveryRadii,
      freeDeliveryThreshold: null,
      prepMinutes: 25,
      deliveryMinutes: 30,
    }
    const { body } = await owner
      .put('/api/settings')
      .send({ ...input, orderAlertPhones: ['07400 654321'] })
      .expect(200)
    expect(body.orderAlertPhones).toEqual(['+44 7400 654321'])
    await owner
      .put('/api/settings')
      .send({ ...input, orderAlertPhones: ['12345'] })
      .expect(400)
  })
})
