/**
 * Errors thrown by rendered components (render, watcher, lifecycle hook, ...).
 * Vue only logs those by default, so a test would pass silently.
 */
const vueErrors: Array<{ error: unknown, info: string }> = []

export const recordVueError = (error: unknown, info: string): void => {
  vueErrors.push({ error, info })
}

/** Fail the running test if a rendered component threw. Called after each test from `setup.ts`. */
export const assertNoVueErrors = (): void => {
  const errors = vueErrors.splice(0)
  if (errors.length) {
    const [{ error, info }] = errors
    throw new Error(`Vue error in ${info}${errors.length > 1 ? ` (and ${errors.length - 1} more)` : ''}`, { cause: error })
  }
}
