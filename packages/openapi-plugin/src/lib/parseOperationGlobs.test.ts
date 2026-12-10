import { describe, expect, it } from 'vitest';
import {
  isSupportedOperationMethod,
  parseOperationGlobs,
  supportedOperationMethods,
} from './parseOperationGlobs.js';

describe('parseOperationGlobs(...)', () => {
  it('parses valid operation methods', () => {
    expect(parseOperationGlobs('post /**')).toEqual({
      methods: ['post'],
      pathGlobs: '/**',
    });
    expect(parseOperationGlobs('get,post,   put /**,/foo/bar')).toEqual({
      methods: ['get', 'post', 'put'],
      pathGlobs: '/**,/foo/bar',
    });
    expect(parseOperationGlobs('PUT,get,post,GET /foo')).toEqual({
      methods: ['get', 'post', 'put'],
      pathGlobs: '/foo',
    });
    expect(parseOperationGlobs('get , , post /foo')).toEqual({
      methods: ['get', 'post'],
      pathGlobs: '/foo',
    });
    expect(parseOperationGlobs('post /{a,b}/**,/c/**')).toEqual({
      methods: ['post'],
      pathGlobs: '/{a,b}/**,/c/**',
    });
  });

  it('throws on invalid operation methods', () => {
    expect(() => parseOperationGlobs('post,fetch??,foo?? /**')).toThrow(
      /Invalid HTTP methods: 'fetch\?\?', 'foo\?\?'/
    );
    expect(() => parseOperationGlobs('gett /files/**')).toThrow(
      /Invalid HTTP method: 'gett'/
    );
    expect(() => parseOperationGlobs('!!/internal/**')).toThrow(
      /Invalid HTTP method: '!'/
    );
  });

  it('parses negated path globs with and without methods', () => {
    expect(parseOperationGlobs('!/internal/**')).toEqual({
      methods: undefined,
      pathGlobs: '!/internal/**',
    });
    expect(parseOperationGlobs('post !/internal/**')).toEqual({
      methods: ['post'],
      pathGlobs: '!/internal/**',
    });
    expect(parseOperationGlobs('get,post !/users/**,!/internal/**')).toEqual({
      methods: ['get', 'post'],
      pathGlobs: '!/users/**,!/internal/**',
    });
    expect(parseOperationGlobs('/**,!/internal/**')).toEqual({
      methods: undefined,
      pathGlobs: '/**,!/internal/**',
    });
    expect(parseOperationGlobs('post /files/**,!/files/public')).toEqual({
      methods: ['post'],
      pathGlobs: '/files/**,!/files/public',
    });
    expect(parseOperationGlobs('post /{files,users}/**,!/internal/**')).toEqual(
      {
        methods: ['post'],
        pathGlobs: '/{files,users}/**,!/internal/**',
      }
    );
  });

  it('exports frozen supportedOperationMethods and isSupportedOperationMethod guard', () => {
    expect(Object.isFrozen(supportedOperationMethods)).toBe(true);
    expect(supportedOperationMethods).toEqual([
      'get',
      'post',
      'put',
      'patch',
      'delete',
      'options',
      'head',
      'trace',
    ]);
    expect(isSupportedOperationMethod('get')).toBe(true);
    expect(isSupportedOperationMethod('trace')).toBe(true);
    expect(isSupportedOperationMethod('GET')).toBe(false);
    expect(isSupportedOperationMethod('fetch')).toBe(false);
    expect(isSupportedOperationMethod('')).toBe(false);
  });
});
