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
