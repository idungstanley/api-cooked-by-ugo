import { env } from '../config/env.js'

const BREVO_SMS_URL = 'https://api.brevo.com/v3/transactionalSMS/sms'

/** Shown as the sender on the phone. Brevo allows up to 11 letters and numbers. */
const SENDER = 'CookedByUgo'

/** Without a Brevo key, texts are logged, so local work never sends a real SMS. */
const send = async (to: string, content: string) => {
  if (!env.BREVO_API_KEY) {
    if (env.NODE_ENV === 'development') console.log(`[sms] to ${to}: ${content}`)
    return
  }
  const response = await fetch(BREVO_SMS_URL, {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      sender: SENDER,
      // Brevo wants the number with its country code and no plus or spaces.
      recipient: to.replace(/\D/g, ''),
      content,
      type: 'transactional',
    }),
  })
  // Brevo explains rejections, such as no SMS credits left, in the body.
  if (!response.ok)
    throw new Error(`Brevo SMS responded ${response.status}: ${await response.text()}`)
}

/** A failed text must never fail the order or action that triggered it. */
export const sendSms = (to: string, content: string) => {
  send(to, content).catch((error) => console.error('SMS failed', error))
}
