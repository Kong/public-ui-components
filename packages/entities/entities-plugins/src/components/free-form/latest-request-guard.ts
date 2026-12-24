/**
 * Guards against out-of-order async responses: only the most recently started request is "current".
 *
 * ```ts
 * const guard = createLatestRequestGuard()
 * const isCurrent = guard.start()
 * const res = await fetch(...)
 * if (!isCurrent()) return // a newer request started (or `invalidate()` was called) meanwhile
 * ```
 */
export function createLatestRequestGuard() {
  let latest = 0

  return {
    /** Start a request, superseding any earlier one. Returns a function telling whether it is still the latest. */
    start(): () => boolean {
      const id = ++latest
      return () => id === latest
    },
    /** Supersede any in-flight request without starting a new one (e.g. when the selection is cleared). */
    invalidate(): void {
      latest++
    },
  }
}
