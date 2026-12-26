import { waitUntil } from '@vercel/functions';

/**
 * Schedules non-blocking background work using Vercel's `waitUntil`.
 * Failures are caught and logged so they never break the user's HTTP response.
 */
export function runInBackground(label: string, task: () => Promise<unknown>): void {
  const safePromise = Promise.resolve()
    .then(() => task())
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[background:${label}] failed: ${message}`);
    });

  try {
    waitUntil(safePromise);
  } catch {
    // Outside Vercel runtime (e.g. local dev / unit tests), safePromise is already attached with .catch
  }
}
