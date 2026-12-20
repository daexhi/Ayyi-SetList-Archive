import { describe, expect, it } from 'vitest';
import {
  clampSeek,
  collectGenres,
  formatTime,
  nextIndex,
  normalizeGenre,
  normalizeGenres,
  parseTrackHash,
  prevIndex,
  shuffleIndex,
  smoothValue,
  buildTrackHash,
} from './playerUtils';
import { setlistSchema, validatedSetlists } from '../data/setlists';

describe('formatTime', () => {
  it('formats minutes and seconds', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(600)).toBe('10:00');
  });
  it('formats hours', () => {
    expect(formatTime(3661)).toBe('1:01:01');
  });
  it('guards invalid input', () => {
    expect(formatTime(Number.NaN)).toBe('0:00');
    expect(formatTime(-5)).toBe('0:00');
    expect(formatTime(Number.POSITIVE_INFINITY)).toBe('0:00');
  });
});

describe('clampSeek', () => {
  it('clamps to range', () => {
    expect(clampSeek(-10, 100)).toBe(0);
    expect(clampSeek(50, 100)).toBe(50);
    expect(clampSeek(150, 100)).toBe(100);
  });
  it('allows any forward seek when duration unknown', () => {
    expect(clampSeek(150, 0)).toBe(150);
  });
});

describe('next/prev navigation', () => {
  it('advances and stops at end when repeat off', () => {
    expect(nextIndex(0, 3, 'off')).toBe(1);
    expect(nextIndex(2, 3, 'off')).toBe(-1);
  });
  it('wraps when repeat all, stays when repeat one', () => {
    expect(nextIndex(2, 3, 'all')).toBe(0);
    expect(nextIndex(1, 3, 'one')).toBe(1);
  });
  it('prev wraps to the last track', () => {
    expect(prevIndex(0, 3)).toBe(2);
    expect(prevIndex(2, 3)).toBe(1);
  });
  it('shuffle never picks current', () => {
    expect(shuffleIndex(1, 3, () => 0.4)).not.toBe(1);
    expect(shuffleIndex(0, 1)).toBe(0);
  });
});

describe('deep link hash', () => {
  it('parses and builds track hashes', () => {
    expect(parseTrackHash('#track=indobounce-mix')).toBe('indobounce-mix');
    expect(parseTrackHash('#collection')).toBeNull();
    expect(buildTrackHash('fest-mix-2024')).toBe('#track=fest-mix-2024');
  });
});

describe('smoothValue', () => {
  it('interpolates toward target', () => {
    expect(smoothValue(0, 100)).toBe(25);
    expect(smoothValue(100, 0, 0.5)).toBe(50);
  });
});

describe('setlist schema', () => {
  it('rejects bad urls and fields', () => {
    expect(() =>
      setlistSchema.parse({ id: 'Bad ID', title: 'X', audioUrl: 'not-a-url', tags: [] }),
    ).toThrow();
  });
  it('accepts a valid entry', () => {
    expect(
      setlistSchema.parse({
        id: 'ok-mix',
        title: 'OK',
        audioUrl: 'https://example.com/a.mp3',
        tags: ['Techno'],
        bpm: 140,
      }).id,
    ).toBe('ok-mix');
  });
});

describe('genre normalization', () => {
  it('uppercases a label and trims whitespace', () => {
    expect(normalizeGenre('Rawstyle')).toBe('RAWSTYLE');
    expect(normalizeGenre('  Techno  ')).toBe('TECHNO');
  });
  it('normalizes every label around the "/" separator', () => {
    expect(normalizeGenre('Bassline Bounce/Bolha')).toBe('BASSLINE BOUNCE / BOLHA');
    expect(normalizeGenre('Bassline Bounce / Bolha')).toBe('BASSLINE BOUNCE / BOLHA');
  });
  it('de-duplicates case-insensitively within one list', () => {
    expect(normalizeGenres(['Rawstyle', 'RAWSTYLE', ' rawstyle ', 'Techno'])).toEqual([
      'RAWSTYLE',
      'TECHNO',
    ]);
  });
  it('keeps genuinely different labels distinct (BASSLINE vs BASSLINE BOUNCE)', () => {
    expect(normalizeGenres(['Bassline', 'Bassline Bounce'])).toEqual([
      'BASSLINE',
      'BASSLINE BOUNCE',
    ]);
  });
  it('collects sorted canonical options across lists', () => {
    expect(collectGenres([['Rawstyle'], ['RAWSTYLE', 'Bassline'], ['Bassline Bounce']])).toEqual([
      'BASSLINE',
      'BASSLINE BOUNCE',
      'RAWSTYLE',
    ]);
  });
  it('the shipped data yields one canonical chip set (RAWSTYLE once)', () => {
    const chips = collectGenres(validatedSetlists.map((item) => item.tags));
    expect(chips).toEqual([
      'BASSLINE',
      'BASSLINE BOUNCE',
      'BIG ROOM',
      'BOLHA',
      'HARD DANCE',
      'HARD TECHNO',
      'HARDCORE',
      'HIPDUT',
      'INDOBOUNCE',
      'INDUSTRIAL TECHNO',
      'OLDSKOOL',
      'RAWSTYLE',
      'TECHNO',
    ]);
    for (const item of validatedSetlists) {
      expect(item.tags).toEqual(normalizeGenres(item.tags));
    }
  });
  it('the schema normalizes and de-duplicates tags on parse', () => {
    const parsed = setlistSchema.parse({
      id: 'genre-mix',
      title: 'Genre Mix',
      audioUrl: 'https://example.com/a.mp3',
      tags: ['Rawstyle', 'RAWSTYLE', ' techno '],
    });
    expect(parsed.tags).toEqual(['RAWSTYLE', 'TECHNO']);
  });
});
