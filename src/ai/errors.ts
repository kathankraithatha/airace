import type { ErrorCategory } from '../instrumentation'

/** An HTTP response with a non-2xx status. The body is never kept, so it cannot leak into telemetry. */
export class HttpStatusError extends Error {
  readonly status: number
  constructor(status: number) {
    super(`HTTP ${status}`)
    this.name = 'HttpStatusError'
    this.status = status
  }
}

export type ClassifyContext = { timedOut: boolean; cancelled: boolean }

const NETWORK_HINT = /network request failed|failed to fetch|network error|internet|unable to resolve host|econnrefused|enotfound|socket/i

/**
 * Maps any thrown value to a sanitised category. Raw messages are never returned
 * or forwarded, because they may contain URLs, keys or user content.
 */
export const classifyError = (error: unknown, context: ClassifyContext): ErrorCategory => {
  if (context.timedOut) return 'timeout'
  if (context.cancelled) return 'cancelled'
  if (error instanceof HttpStatusError) {
    if (error.status >= 500) return 'http_5xx'
    if (error.status >= 400) return 'http_4xx'
    return 'unknown'
  }
  if (error instanceof Error && error.name === 'AbortError') return 'cancelled'
  // React Native reports a dropped connection as TypeError("Network request failed"); match on the message, not the type.
  if (error instanceof Error && NETWORK_HINT.test(error.message)) return 'network_unreachable'
  return 'unknown'
}
