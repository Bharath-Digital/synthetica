import { describe, expect, it } from 'vitest';

import { parseAbbreviatedNumber, parsePostEngagement } from '../engagement-parser';

describe('parseAbbreviatedNumber', () => {
  describe('basic numbers', () => {
    it.each([
      ['500', 500],
      ['1234', 1234],
      ['0', 0],
      ['1,234', 1234],
      ['1,234,567', 1234567],
    ])('parses %s as %d', (input, expected) => {
      expect(parseAbbreviatedNumber(input)).toBe(expected);
    });
  });

  describe('K suffix', () => {
    it.each([
      ['1.2K', 1200],
      ['1.2k', 1200],
      ['15K', 15000],
      ['0.5K', 500],
      ['999K', 999000],
    ])('parses %s as %d', (input, expected) => {
      expect(parseAbbreviatedNumber(input)).toBe(expected);
    });
  });

  describe('M suffix', () => {
    it.each([
      ['2.3M', 2300000],
      ['1M', 1000000],
      ['0.1M', 100000],
      ['2.3m', 2300000],
    ])('parses %s as %d', (input, expected) => {
      expect(parseAbbreviatedNumber(input)).toBe(expected);
    });
  });

  describe('B suffix', () => {
    it.each([
      ['1.5B', 1500000000],
      ['1B', 1000000000],
    ])('parses %s as %d', (input, expected) => {
      expect(parseAbbreviatedNumber(input)).toBe(expected);
    });
  });

  describe('with labels', () => {
    it.each([
      ['1.2K likes', 1200],
      ['500 shares', 500],
      ['2.3M views', 2300000],
      ['2 comments', 2],
      ['4 Like', 4],
      ['7 Views', 7],
    ])('parses %s as %d', (input, expected) => {
      expect(parseAbbreviatedNumber(input)).toBe(expected);
    });
  });

  describe('edge cases', () => {
    it.each([
      [null, null],
      [undefined, null],
      ['', null],
      [' ', null],
      ['-1', null],
      ['NaN', null],
      [Number.NaN, null],
      [Number.POSITIVE_INFINITY, null],
      [Number.NEGATIVE_INFINITY, null],
      ['abc', null],
      ['1.2.3', null],
      [42, 42],
      [0, 0],
      [-5, null],
      ['-', null],
      ['+1.2K', 1200],
      ['.5K', 500],
      [' 1,200 ', 1200],
    ])('returns %s for %o', (input, expected) => {
      expect(parseAbbreviatedNumber(input)).toBe(expected);
    });
  });
});

describe('parsePostEngagement', () => {
  it('parses all valid engagement fields and marks allNull as false', () => {
    expect(
      parsePostEngagement({
        likes: '1.2K',
        shares: '500',
        comments: '2.3K',
        views: '1M',
      })
    ).toEqual({
      likes: 1200,
      shares: 500,
      comments: 2300,
      views: 1000000,
      allNull: false,
      parseErrors: [],
    });
  });

  it('marks allNull as true when every field is null', () => {
    expect(
      parsePostEngagement({
        likes: null,
        shares: null,
        comments: null,
        views: null,
      })
    ).toEqual({
      likes: null,
      shares: null,
      comments: null,
      views: null,
      allNull: true,
      parseErrors: [],
    });
  });

  it('tracks parse errors only for present unparseable fields', () => {
    expect(
      parsePostEngagement({
        likes: '500',
        shares: null,
        comments: 'abc',
        views: '1K',
      })
    ).toEqual({
      likes: 500,
      shares: null,
      comments: null,
      views: 1000,
      allNull: false,
      parseErrors: ['comments'],
    });
  });

  it('marks allNull as true when all fields are undefined', () => {
    expect(parsePostEngagement({})).toEqual({
      likes: null,
      shares: null,
      comments: null,
      views: null,
      allNull: true,
      parseErrors: [],
    });
  });

  it('parses zero values without marking the result as all null', () => {
    expect(
      parsePostEngagement({
        likes: '0',
        shares: '0',
        comments: '0',
        views: '0',
      })
    ).toEqual({
      likes: 0,
      shares: 0,
      comments: 0,
      views: 0,
      allNull: false,
      parseErrors: [],
    });
  });

  it('records multiple parse errors in field order', () => {
    expect(
      parsePostEngagement({
        likes: 'bad',
        shares: '-1',
        comments: 'NaN',
        views: '1K',
      })
    ).toEqual({
      likes: null,
      shares: null,
      comments: null,
      views: 1000,
      allNull: false,
      parseErrors: ['likes', 'shares', 'comments'],
    });
  });

  it('accepts numeric values and rounds finite positive numbers', () => {
    expect(
      parsePostEngagement({
        likes: 42,
        shares: 0,
        comments: 1.6,
        views: 999.4,
      })
    ).toEqual({
      likes: 42,
      shares: 0,
      comments: 2,
      views: 999,
      allNull: false,
      parseErrors: [],
    });
  });

  it('treats whitespace strings as parse errors because the fields are present', () => {
    expect(
      parsePostEngagement({
        likes: ' ',
        shares: '\t',
        comments: '\n',
        views: null,
      })
    ).toEqual({
      likes: null,
      shares: null,
      comments: null,
      views: null,
      allNull: true,
      parseErrors: ['likes', 'shares', 'comments'],
    });
  });

  it('supports labeled strings in engagement fields', () => {
    expect(
      parsePostEngagement({
        likes: '1.2K likes',
        shares: '500 shares',
        comments: '2 comments',
        views: '2.3M views',
      })
    ).toEqual({
      likes: 1200,
      shares: 500,
      comments: 2,
      views: 2300000,
      allNull: false,
      parseErrors: [],
    });
  });

  it('marks allNull as true when every provided field fails to parse', () => {
    expect(
      parsePostEngagement({
        likes: 'bad',
        shares: '-10',
        comments: '1.2.3',
        views: 'Infinity',
      })
    ).toEqual({
      likes: null,
      shares: null,
      comments: null,
      views: null,
      allNull: true,
      parseErrors: ['likes', 'shares', 'comments', 'views'],
    });
  });
});
