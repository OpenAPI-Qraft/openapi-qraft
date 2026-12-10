import { describe, expect, it } from 'vitest';
import { splitCommaSeparatedGlobs } from './splitCommaSeparatedGlobs.js';

describe('splitCommaSeparatedGlobs', () => {
  it('should split a comma-separated list of globs', () => {
    expect(splitCommaSeparatedGlobs('   /foo ,    /bar/**, ,')).toEqual([
      '/foo',
      '/bar/**',
    ]);
  });

  it('should remove empty globs', () => {
    expect(splitCommaSeparatedGlobs('   ,,,,, ')).toEqual([]);
  });

  it('return an empty array if input is undefined', () => {
    expect(splitCommaSeparatedGlobs(undefined)).toEqual([]);
  });

  it('accepts multiple inputs', () => {
    expect(
      splitCommaSeparatedGlobs(['foo,bar', 'baz,foobar', undefined])
    ).toEqual(['foo', 'bar', 'baz', 'foobar']);
  });

  it('removes redundant inputs', () => {
    expect(splitCommaSeparatedGlobs(['foo,bar', 'bar,baz'])).toEqual([
      'foo',
      'bar',
      'baz',
    ]);
  });

  it('should throw an error on invalid input', () => {
    // @ts-expect-error - invalid input
    expect(() => splitCommaSeparatedGlobs(null)).toThrowError();
    // @ts-expect-error - invalid input
    expect(() => splitCommaSeparatedGlobs(false)).toThrowError();
    // @ts-expect-error - invalid input
    expect(() => splitCommaSeparatedGlobs(0)).toThrowError();
    // @ts-expect-error - invalid input
    expect(() => splitCommaSeparatedGlobs({})).toThrowError();
    // @ts-expect-error - invalid input
    expect(() => splitCommaSeparatedGlobs(Symbol())).toThrowError();
    // @ts-expect-error - invalid input
    expect(() => splitCommaSeparatedGlobs(() => {})).toThrowError();
    // @ts-expect-error - invalid element inside array
    expect(() => splitCommaSeparatedGlobs(['/foo', null])).toThrowError(
      'Invalid input'
    );
  });

  it('preserves commas inside brace expansion groups', () => {
    expect(splitCommaSeparatedGlobs('/{a,b}/**')).toEqual(['/{a,b}/**']);
    expect(splitCommaSeparatedGlobs('/{a,b}/**, /c/**')).toEqual([
      '/{a,b}/**',
      '/c/**',
    ]);
    expect(
      splitCommaSeparatedGlobs('use{Query,Mutation},queryOptions')
    ).toEqual(['use{Query,Mutation}', 'queryOptions']);
    expect(splitCommaSeparatedGlobs('/{files,users}/**,!/internal/**')).toEqual(
      ['/{files,users}/**', '!/internal/**']
    );
  });

  it('trims and deduplicates brace expansion globs', () => {
    expect(splitCommaSeparatedGlobs(' /{a,b}/** , /{a,b}/** ')).toEqual([
      '/{a,b}/**',
    ]);
    expect(
      splitCommaSeparatedGlobs([' /{a,b}/** ', '/c/**', ' /{a,b}/** '])
    ).toEqual(['/c/**', '/{a,b}/**']);
  });

  it('supports nested brace expansion groups', () => {
    expect(splitCommaSeparatedGlobs('/{a,{b,c}}/**, /d/**')).toEqual([
      '/{a,{b,c}}/**',
      '/d/**',
    ]);
    expect(
      splitCommaSeparatedGlobs(
        'use{Suspense{Query,InfiniteQuery},Mutation},queryOptions'
      )
    ).toEqual(['use{Suspense{Query,InfiniteQuery},Mutation}', 'queryOptions']);
  });

  it('handles unclosed and unmatched braces safely without leaking across array elements', () => {
    expect(splitCommaSeparatedGlobs('/{a,b')).toEqual(['/{a,b']);
    expect(splitCommaSeparatedGlobs('/foo,/{a,b,/c')).toEqual([
      '/foo',
      '/{a,b,/c',
    ]);
    expect(splitCommaSeparatedGlobs(['/{a,b', '/c,/d'])).toEqual([
      '/{a,b',
      '/c',
      '/d',
    ]);
    expect(splitCommaSeparatedGlobs('/a}/foo,/b/**')).toEqual([
      '/a}/foo',
      '/b/**',
    ]);
  });
});
