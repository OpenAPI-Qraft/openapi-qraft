import { describe, expect, it } from 'vitest';
import { shelfMerge } from '../lib/shelfMerge.js';

describe('shelfMerge', () => {
  it('merges simple objects', async () => {
    expect(shelfMerge(1, { path: 1 }, { query: 2 }, { header: 3 })).toEqual({
      path: 1,
      query: 2,
      header: 3,
    });
  });

  it('merges simple objects with overlapping', async () => {
    expect(
      shelfMerge(2, { path: 1 }, { path: { id: 22 } }, { header: 3 })
    ).toEqual({
      path: { id: 22 },
      header: 3,
    });
  });

  it('merges objects with overlapping in child objects', async () => {
    expect(
      shelfMerge(
        2,
        { query: { id: 11, page: 22 } },
        { query: { id: 44, limit: 33 } },
        { header: 3 }
      )
    ).toEqual({
      query: { id: 44, page: 22, limit: 33 },
      header: 3,
    });
  });

  it('merges objects with overlapping in child objects on specific depth (1)', async () => {
    expect(
      shelfMerge(
        1,
        { query: { id: 11, page: 22 } },
        { query: { id: 44, limit: 33 } },
        { header: 3 }
      )
    ).toEqual({
      query: { id: 44, limit: 33 },
      header: 3,
    });
  });

  it('merges objects with overlapping in child objects on specific depth (2)', async () => {
    expect(
      shelfMerge(
        2,
        { query: { id: 11, page: 22 } },
        { query: { id: 44, limit: 33 } },
        { header: 3 }
      )
    ).toEqual({
      query: { id: 44, limit: 33, page: 22 },
      header: 3,
    });
  });

  it('merges arrays without nesting', async () => {
    expect(
      shelfMerge(
        2,
        { query: [{ id: 11, page: 22 }] },
        { query: [{ id: 44, limit: 33 }] },
        { header: 3 }
      )
    ).toEqual({
      query: [{ id: 44, limit: 33 }],
      header: 3,
    });
  });

  it('merges objects with overlapping in child objects and depth', async () => {
    expect(
      shelfMerge(
        3,
        { query: { one: { id: 11, page: 22 }, two: { ids: [55] } } },
        { query: { one: { id: 44, limit: 33 }, three: { filter: 66 } } },
        { header: 3 }
      )
    ).toEqual({
      query: {
        one: { id: 44, page: 22, limit: 33 },
        two: { ids: [55] },
        three: { filter: 66 },
      },
      header: 3,
    });
  });

  it('preserves null and non-plain object property values instead of coercing to {}', () => {
    const date = new Date('2026-01-01T00:00:00.000Z');
    const headers = new Headers({ 'x-test': '1' });
    const formData = new FormData();
    formData.append('field', 'value');

    const result = shelfMerge<Record<string, unknown>>(
      2,
      {
        query: { page: 1 },
        header: { 'x-old': '1' },
        date: { old: true },
        body: { old: true },
      },
      {
        query: null,
        header: headers,
        date,
        body: formData,
      }
    );

    expect(result.query).toBeNull();
    expect(result.header).toBe(headers);
    expect(result.date).toBe(date);
    expect(result.body).toBe(formData);
  });

  it('ignores non-plain top-level arguments', () => {
    class CustomBox {
      value = 1;
    }
    const formData = new FormData();
    formData.append('field', 'value');

    expect(
      shelfMerge<unknown>(
        2,
        { query: { page: 1 } },
        ['ignored'],
        formData,
        new CustomBox(),
        'ignored',
        null,
        undefined
      )
    ).toEqual({ query: { page: 1 } });
  });

  it('merges null-prototype plain objects', () => {
    const base = Object.create(null) as Record<string, unknown>;
    base.query = { limit: 10 };
    const override = Object.create(null) as Record<string, unknown>;
    override.query = { cursor: 'p2' };

    expect(shelfMerge(2, base, override)).toEqual({
      query: { limit: 10, cursor: 'p2' },
    });
  });
});
