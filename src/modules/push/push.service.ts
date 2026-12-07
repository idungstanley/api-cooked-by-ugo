import webPush from 'web-push'
import { ROLE_PERMISSIONS, type Role } from '../../config/constants.js'
import { env } from '../../config/env.js'
import { Staff } from '../staff/staff.model.js'
import { PushKeys, PushSubscription } from './push.model.js'

const KEYS_ID = 'vapid'

/** Creates the key pair on first use. Two servers racing both end up with the same saved pair. */
export const getPushKeys = async () => {
  const existing = await PushKeys.findById(KEYS_ID)
  if (existing) return existing
  const { publicKey, privateKey } = webPush.generateVAPIDKeys()
  const saved = await PushKeys.findOneAndUpdate(
    { _id: KEYS_ID },
    { $setOnInsert: { publicKey, privateKey } },
    { upsert: true, returnDocument: 'after' },
  )
  if (!saved) throw new Error('Could not save the push keys')
  return saved
}

export interface PushMessage {
  title: string
  body: string
  /** The admin page the notification opens. */
  url: string
  /** Notifications with the same tag replace each other instead of stacking. */
  tag: string
}

/** Phones whose subscription is gone or expired answer 404 or 410, so they are removed. */
const GONE = new Set([404, 410])

/**
 * Sends to every device of active staff who can see orders, so riders are left out.
 * `onlyStaffId` limits it to one person, for the test button.
 */
export const notifyOrderStaff = async (message: PushMessage, onlyStaffId?: string) => {
  const roles = (Object.keys(ROLE_PERMISSIONS) as Role[]).filter((role) =>
    ROLE_PERMISSIONS[role].includes('orders'),
  )
  const staffIds = (
    await Staff.find(
      { active: true, role: { $in: roles }, ...(onlyStaffId && { _id: onlyStaffId }) },
      { _id: 1 },
    )
  ).map(({ _id }) => _id)
  const subscriptions = await PushSubscription.find({ staffId: { $in: staffIds } })
  if (subscriptions.length === 0) return

  const { publicKey, privateKey } = await getPushKeys()
  const options = {
    vapidDetails: { subject: env.SITE_URL, publicKey, privateKey },
    // A new order older than 15 minutes is not worth buzzing a phone for.
    TTL: 15 * 60,
    urgency: 'high' as const,
  }
  const payload = JSON.stringify(message)

  await Promise.all(
    subscriptions.map(({ _id, endpoint, keys }) =>
      webPush.sendNotification({ endpoint, keys }, payload, options).catch(async (error) => {
        if (GONE.has((error as { statusCode?: number }).statusCode ?? 0)) {
          await PushSubscription.deleteOne({ _id })
        } else {
          console.error('Push failed', error)
        }
      }),
    ),
  )
}
