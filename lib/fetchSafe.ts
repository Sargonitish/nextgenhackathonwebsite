/**
 * Wraps `fetch` with a hard timeout via AbortController so requests on flaky venue Wi-Fi
 * fail cleanly with a clear error instead of hanging indefinitely.
 */
export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 15_000
): Promise<Response> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You appear to be offline. Reconnect to Wi-Fi and try again.');
  }

  const controller = new AbortController();
  const existingSignal = init.signal;
  const onAbort = () => controller.abort();
  if (existingSignal) {
    if (existingSignal.aborted) {
      controller.abort();
    } else {
      existingSignal.addEventListener('abort', onAbort, { once: true });
    }
  }

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err: unknown) {
    if (timedOut && err instanceof Error && err.name === 'AbortError') {
      throw new Error('Request timed out on slow network. Please try again.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (existingSignal) {
      existingSignal.removeEventListener('abort', onAbort);
    }
  }
}
