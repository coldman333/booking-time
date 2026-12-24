import type { APIError } from 'payload'

/**
 * Recognises Payload's own errors by their shape. A production build can hold two copies of Payload, one for the
 * proxy and one for the routes, so `instanceof APIError` misses an error that the other copy threw.
 * A numeric status alone is not enough: errors from other libraries carry one too.
 */
export function isPayloadError(error: unknown): error is APIError {
  if (!(error instanceof Error)) return false
  const { status, isOperational, isPublic } = error as Partial<APIError>
  return Number.isInteger(status) && isOperational === true && typeof isPublic === 'boolean'
}

/** An expected refusal, such as a wrong password or a taken slot. Everything else is a server error. */
export function isPayloadClientError(error: unknown): error is APIError {
  return isPayloadError(error) && error.status >= 400 && error.status < 500
}
