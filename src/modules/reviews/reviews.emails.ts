import { env } from '../../config/env.js'
import { escapeHtml, sendEmail } from '../../services/email.js'
import { button, label, layout, money, panel, paragraph } from '../../services/emailLayout.js'
import type { ReviewDoc } from './reviews.model.js'

/** How much of the comment the email shows before "Read the full review". */
const PREVIEW_LENGTH = 300

const stars = (rating: number) => '★'.repeat(rating) + '☆'.repeat(5 - rating)

const preview = (comment: string) =>
  comment.length > PREVIEW_LENGTH ? `${comment.slice(0, PREVIEW_LENGTH).trimEnd()}…` : comment

/** Tells the kitchen inbox a customer has left a review, with a preview of what they said. */
export const emailNewReview = (review: ReviewDoc) => {
  if (!env.KITCHEN_EMAIL) return
  const comment = review.comment?.trim()

  sendEmail({
    to: env.KITCHEN_EMAIL,
    subject: `New ${review.rating}★ review from ${review.displayName}`,
    html: layout({
      heading: 'Someone has reviewed your store',
      preview: comment ? `"${preview(comment).slice(0, 90)}"` : `${review.rating} out of 5 stars`,
      body: `${paragraph(
        `<strong>${escapeHtml(review.displayName)}</strong> left a review on order <strong>${escapeHtml(
          review.orderNumber,
        )}</strong> (${money(review.orderTotal)}).`,
      )}
      ${panel(
        `<div style="font-size:22px;letter-spacing:2px;color:#e0a100">${stars(review.rating)}</div>
        <div style="margin-top:4px">${review.rating} out of 5</div>
        ${
          comment
            ? `<p style="margin:12px 0 0;font-style:italic">"${escapeHtml(preview(comment))}"</p>`
            : '<p style="margin:12px 0 0;color:#777">No comment, just a star rating.</p>'
        }
        ${
          review.likedItems.length
            ? `<div style="margin-top:12px">${label('Dishes they liked')}${review.likedItems
                .map(escapeHtml)
                .join(', ')}</div>`
            : ''
        }`,
        review.rating <= 2 ? 'alert' : 'normal',
      )}
      ${paragraph('You can reply to it, or hide it from the website, in the admin.')}
      ${button('Read and reply', `${env.ADMIN_URL}/reviews`)}`,
    }),
  })
}
