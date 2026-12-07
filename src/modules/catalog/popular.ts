import { Order } from '../orders/orders.model.js'
import { Dish } from './catalog.model.js'

/** A dish that has been in more than this many orders gets the Popular badge on its own. */
export const POPULAR_AFTER_ORDERS = 2

/** Orders that never went through do not count towards Popular. */
const NOT_COUNTED = ['pending-payment', 'cancelled']

/**
 * Adds the Popular badge to dishes ordered in more than two real orders. It only ever adds the
 * badge, so a dish the owner marked Popular by hand keeps it. Pass dish ids to check only those.
 */
export const markPopularDishes = async (dishIds?: string[]) => {
  const counts = await Order.aggregate<{ _id: string }>([
    { $match: { status: { $nin: NOT_COUNTED } } },
    { $unwind: '$items' },
    ...(dishIds ? [{ $match: { 'items.productId': { $in: dishIds } } }] : []),
    // Count each order once per dish, however many portions it had.
    { $group: { _id: { order: '$_id', dish: '$items.productId' } } },
    { $group: { _id: '$_id.dish', orders: { $sum: 1 } } },
    { $match: { orders: { $gt: POPULAR_AFTER_ORDERS } } },
  ])
  if (!counts.length) return
  await Dish.updateMany(
    { _id: { $in: counts.map(({ _id }) => _id) }, badges: { $ne: 'Popular' } },
    { $addToSet: { badges: 'Popular' } },
  )
}
