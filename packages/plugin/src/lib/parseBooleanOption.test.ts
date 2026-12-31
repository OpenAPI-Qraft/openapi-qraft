import { InvalidArgumentError } from 'commander';
import { describe, expect, it } from 'vitest';
import { parseBooleanOption } from './parseBooleanOption.js';

describe('parseBooleanOption', () => {
  it('parses true and false case-insensitively', () => {
    expect(parseBooleanOption('true')).toBe(true);
    expect(parseBooleanOption('TRUE')).toBe(true);
    expect(parseBooleanOption('True')).toBe(true);
    expect(parseBooleanOption('false')).toBe(false);
    expect(parseBooleanOption('FALSE')).toBe(false);
    expect(parseBooleanOption('False')).toBe(false);
  });

  it('throws InvalidArgumentError on non-boolean values', () => {
    expect(() => parseBooleanOption('yes')).toThrow(InvalidArgumentError);
    expect(() => parseBooleanOption('yes')).toThrowError(
      'Expected "true" or "false", received "yes".'
    );
    expect(() => parseBooleanOption('')).toThrowError(
      'Expected "true" or "false", received "".'
    );
  });
});
