import { metric } from '@vercel/functions';

/**
 * Emits a low-cardinality Vercel Custom Metric sample.
 * Safe no-op in local development, unit tests, and non-Vercel environments.
 */
export function recordMetric(
  name: string,
  value: number,
  attributes?: Record<string, string | number | boolean>
): void {
  try {
    const stringAttrs = attributes
      ? Object.fromEntries(Object.entries(attributes).map(([k, v]) => [k, String(v)]))
      : undefined;
    metric(name, value, stringAttrs);
  } catch {
    // Ignore outside Vercel runtime
  }
}
