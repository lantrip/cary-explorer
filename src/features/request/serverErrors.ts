// Turns a failed send into messages for the form. Server text is shown only when it is a short plain string, never raw HTML.
import type { Errors, FieldName } from './form'

export interface Failure {
  /** One plain sentence for the summary; empty when the sign-in prompt already says it. */
  message: string
  fields: Errors
  /** Lines for fields the form does not have. */
  summary: string[]
}

export const MSG_RATE = 'You have sent several requests in the last hour. Please try again later.'
export const MSG_LONG = 'Your request is too long. Please shorten the text and try again.'
export const MSG_OFFLINE = 'We could not reach the server. Your text is still here. Please try again.'
export const MSG_OTHER = 'Something went wrong on our side. Your text is still here. Please try again later.'
const MSG_CHECK = 'Some details were not accepted. Please check the form and try again.'

// The server's camelCase names, mapped to the form's fields (a map point is two fields there).
const FIELD_FOR: Record<string, FieldName> = {
  kind: 'kind', title: 'title', category: 'category', address: 'address', lat: 'point', lon: 'point', website: 'website',
  description: 'description', reason: 'reason', contactName: 'contactName', contactEmail: 'contactEmail',
}

/** The first plain-text message in a DRF error value (a string or a list of them), cut short. */
function firstText(v: unknown): string | null {
  const s = Array.isArray(v) ? v.find((x) => typeof x === 'string') : v
  return typeof s === 'string' && s.trim() ? s.trim().slice(0, 200) : null
}

/** `status` is null when the request never got an answer (network error, timeout). */
export function failureFrom(status: number | null, body: unknown): Failure {
  const none = { fields: {}, summary: [] }
  if (status === null) return { message: MSG_OFFLINE, ...none }
  if (status === 401) return { message: '', ...none }
  if (status === 413) return { message: MSG_LONG, ...none }
  if (status === 429) return { message: MSG_RATE, ...none }
  if (status !== 400) return { message: MSG_OTHER, ...none }
  const fields: Errors = {}
  const summary: string[] = []
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    for (const [key, value] of Object.entries(body).slice(0, 20)) {
      const text = firstText(value)
      if (!text) continue
      const field = Object.hasOwn(FIELD_FOR, key) ? FIELD_FOR[key] : undefined
      if (field) fields[field] ??= text
      else summary.push(key === 'non_field_errors' || key === 'detail' ? text : `${key.slice(0, 40)}: ${text}`)
    }
  }
  return { message: MSG_CHECK, fields, summary }
}
