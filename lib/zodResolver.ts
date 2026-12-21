import type { FieldErrors, FieldValues, Resolver } from 'react-hook-form';
import type { ZodType } from 'zod';

/**
 * Zod v4-compatible resolver for react-hook-form using safeParse
 * (avoids @hookform/resolvers v3 throwing unhandled ZodError on Zod v4).
 */
export function zodSafeResolver<T extends FieldValues>(
  schema: ZodType<T>
): Resolver<T> {
  return async (values) => {
    const result = schema.safeParse(values);
    if (result.success) {
      return {
        values: result.data,
        errors: {},
      };
    }

    const errors: Record<string, any> = {};
    for (const issue of result.error.issues) {
      const path = issue.path;
      if (!path || path.length === 0) continue;

      let cursor = errors;
      for (let i = 0; i < path.length - 1; i++) {
        const key = String(path[i]);
        if (!cursor[key] || typeof cursor[key] !== 'object') {
          cursor[key] = typeof path[i + 1] === 'number' ? [] : {};
        }
        cursor = cursor[key];
      }

      const lastKey = String(path[path.length - 1]);
      if (!cursor[lastKey]) {
        cursor[lastKey] = {
          type: issue.code || 'validation',
          message: issue.message,
        };
      }
    }

    return {
      values: {},
      errors: errors as FieldErrors<T>,
    };
  };
}
