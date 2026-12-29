/**
 * Merges plain objects up to the provided depth.
 * Non-plain values overwrite earlier values instead of being recursed into.
 * @param depth - Maximum nesting depth to merge.
 * @param args - Objects to merge from left to right.
 * @returns A new object containing the merged properties.
 */
export function shelfMerge<T>(depth = 2, ...args: T[]): T {
  const merged = args.reduce<Record<string, unknown>>((acc, arg) => {
    if (!isPlainObject(arg)) return acc;

    for (const [key, value] of Object.entries(arg)) {
      acc[key] =
        depth > 1 && isPlainObject(value)
          ? shelfMerge(depth - 1, acc[key], value)
          : value;
    }

    return acc;
  }, {});

  return merged as T;
}

/**
 * Checks whether a value is a plain object (object literal or null-prototype object).
 * @param value - Value to inspect.
 * @returns `true` when `value` is a non-null object with prototype `Object.prototype` or `null`.
 */
export function isPlainObject(
  value: unknown
): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
