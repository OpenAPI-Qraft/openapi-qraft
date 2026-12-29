import { isPlainObject } from './isPlainObject.js';

/**
 * Merges plain objects up to the provided depth.
 * Non-plain values overwrite earlier values instead of being recursed into.
 * @param depth - Maximum nesting depth to merge.
 * @param args - Objects to merge from left to right.
 * @returns A new plain object containing the merged properties.
 */
export function shelfMerge<T>(depth = 2, ...args: T[]): NonNullable<T> {
  const merged = args.reduce<Record<string, unknown>>((acc, arg) => {
    if (!isPlainObject(arg)) return acc;

    for (const [key, value] of Object.entries(arg)) {
      if (key === '__proto__') continue;

      acc[key] =
        depth > 1 && isPlainObject(value)
          ? shelfMerge(depth - 1, acc[key], value)
          : value;
    }

    return acc;
  }, {});

  return merged as NonNullable<T>;
}
