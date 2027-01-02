import { after } from 'next/server';
import { waitUntil } from '@vercel/functions';

/**
 * Schedules non-blocking background work using Next.js `after`, falling back
 * to Vercel's `waitUntil` when called outside a Next.js request scope (e.g. unit tests).
 * Failures are caught and logged so they never break the user's HTTP response.
 */
export function runInBackground(label: string, task: () => Promise<unknown>): void {
  const safeTask = () =>
    Promise.resolve()
      .then(() => task())
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`[background:${label}] failed: ${message}`);
      });

  try {
    after(safeTask);
  } catch {
    const safePromise = safeTask();
    try {
      waitUntil(safePromise);
    } catch {
      // Outside Next.js and Vercel runtime (e.g. local scripts / unit tests), safePromise is already attached with .catch
    }
  }
}
