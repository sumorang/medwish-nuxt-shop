// Cancel the previous scope and reject late completions even when a client ignores AbortSignal.
export function createHomeContentGeneration() {
  let active: AbortController | null = null
  return {
    start() {
      active?.abort()
      const controller = new AbortController()
      active = controller
      return { signal: controller.signal, current: () => active === controller && !controller.signal.aborted }
    },
    stop() { active?.abort(); active = null },
  }
}
