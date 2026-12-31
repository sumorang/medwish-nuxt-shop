/** Shared default HTTP request deadline (milliseconds). */
export const DEFAULT_API_TIMEOUT_MS = 60_000

/** Keep caller cancellation and the request deadline effective at the same time. */
export function createApiDeadline(timeoutMs: number, callerSignal?: AbortSignal | null): AbortSignal {
  const deadline = AbortSignal.timeout(timeoutMs)
  return callerSignal ? AbortSignal.any([callerSignal, deadline]) : deadline
}
