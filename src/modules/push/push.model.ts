import { model, Schema } from 'mongoose'
import { baseOptions } from '../../lib/schemaOptions.js'

/** One phone or computer that asked for new-order notifications. */
export interface PushSubscriptionDoc {
  _id: string
  endpoint: string
  keys: { p256dh: string; auth: string }
  staffId: string
  device?: string
}

export const PushSubscription = model<PushSubscriptionDoc>(
  'PushSubscription',
  new Schema<PushSubscriptionDoc>(
    {
      _id: { type: String, required: true },
      endpoint: { type: String, required: true, unique: true },
      keys: {
        type: new Schema({ p256dh: String, auth: String }, { _id: false }),
        required: true,
      },
      staffId: { type: String, required: true, index: true },
      device: String,
    },
    baseOptions,
  ),
)

/**
 * The key pair that signs notifications (VAPID). Made once and kept in the database, so there
 * is nothing to set up on the server. Changing it would cancel every phone's subscription.
 */
export interface PushKeysDoc {
  _id: string
  publicKey: string
  privateKey: string
}

export const PushKeys = model<PushKeysDoc>(
  'PushKeys',
  new Schema<PushKeysDoc>(
    {
      _id: { type: String, required: true },
      publicKey: { type: String, required: true },
      privateKey: { type: String, required: true },
    },
    baseOptions,
  ),
)
