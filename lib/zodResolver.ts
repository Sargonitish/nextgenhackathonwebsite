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
      if (!path || path.length === 0) {
        if (!errors.root) {
          errors.root = {
            type: issue.code || 'validation',
            message: issue.message,
          };
        }
        continue;
      }

      let cursor = errors;
      for (let i = 0; i < path.length - 1; i++) {
        const key = String(path[i]);
        const nextIsIndex = typeof path[i + 1] === 'number';
        if (!cursor[key] || typeof cursor[key] !== 'object') {
          cursor[key] = nextIsIndex ? [] : {};
        } else if (nextIsIndex && !Array.isArray(cursor[key])) {
          const existing = cursor[key];
          const arr: any = [];
          if (existing.message) {
            arr.type = existing.type;
            arr.message = existing.message;
            arr.root = existing.root || { type: existing.type, message: existing.message };
          }
          cursor[key] = arr;
        }
        cursor = cursor[key];
      }

      const lastKey = String(path[path.length - 1]);
      if (!cursor[lastKey]) {
        cursor[lastKey] = {
          type: issue.code || 'validation',
          message: issue.message,
        };
      } else if (typeof cursor[lastKey] === 'object' && !cursor[lastKey].message) {
        cursor[lastKey].type = issue.code || 'validation';
        cursor[lastKey].message = issue.message;
        if (!cursor[lastKey].root) {
          cursor[lastKey].root = {
            type: issue.code || 'validation',
            message: issue.message,
          };
        }
      }
    }

    return {
      values: {},
      errors: errors as FieldErrors<T>,
    };
  };
}
