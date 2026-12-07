import { Router } from 'express'
import { z } from 'zod'
import { createId } from '../../lib/ids.js'
import { currentStaff, requireAuth, requirePermission } from '../../middleware/auth.js'
import { parse } from '../../middleware/validate.js'
import { PushSubscription } from './push.model.js'
import { getPushKeys, notifyOrderStaff } from './push.service.js'

const subscriptionInput = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
  device: z.string().trim().max(120).optional(),
})

export const pushRouter = Router()
pushRouter.use(requireAuth, requirePermission('orders'))

/** The public half of the signing key, which the browser needs to subscribe. */
pushRouter.get('/key', async (_req, res) => {
  res.json({ publicKey: (await getPushKeys()).publicKey })
})

/** Saves this device. Signing in as someone else on the same phone moves it to them. */
pushRouter.post('/subscriptions', async (req, res) => {
  const { endpoint, keys, device } = parse(subscriptionInput, req.body)
  const staffId = currentStaff(req)._id
  await PushSubscription.findOneAndUpdate(
    { endpoint },
    { $set: { keys, staffId, device }, $setOnInsert: { _id: createId('push') } },
    { upsert: true },
  )
  res.status(201).json({ ok: true })
})

pushRouter.post('/subscriptions/remove', async (req, res) => {
  const { endpoint } = parse(z.object({ endpoint: z.url() }), req.body)
  await PushSubscription.deleteOne({ endpoint, staffId: currentStaff(req)._id })
  res.status(204).end()
})

/** Sends a test notification to every device of the person asking. */
pushRouter.post('/test', async (req, res) => {
  const staff = currentStaff(req)
  await notifyOrderStaff(
    {
      title: 'Order alerts are on',
      body: 'This is how new orders will look on this device.',
      url: '/orders',
      tag: 'test',
    },
    staff._id,
  )
  res.json({ ok: true })
})
