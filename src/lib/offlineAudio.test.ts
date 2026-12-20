/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { describe, expect, it } from 'vitest';
import {
  downloadProgressPercent,
  idleOfflineState,
  offlineCacheKey,
  parseRangeHeader,
} from './offlineAudio';

const DROPBOX_URL =
  'https://dl.dropboxusercontent.com/scl/fi/gi9qf0xxstknhqp0qcg6g/hardcore_rawstyle_mix.MP3?rlkey=osd62cqf4gmuv6vcka8pbf754&st=rulxqy4d';

describe('offlineCacheKey', () => {
  it('derives a stable own-origin key from the pathname, ignoring the signature query', () => {
    const key = offlineCacheKey(DROPBOX_URL, 'https://ayyi.example');
    expect(key).toBe(
      'https://ayyi.example/offline-audio/scl/fi/gi9qf0xxstknhqp0qcg6g/hardcore_rawstyle_mix.MP3',
    );
    // Rotated/expired signature must still hit the same cached entry.
    const rotated = DROPBOX_URL.replace(/rlkey=[^&]+/, 'rlkey=rotatedtoken').replace(
      /st=[^&]+/,
      'st=newtoken',
    );
    expect(offlineCacheKey(rotated, 'https://ayyi.example')).toBe(key);
  });

  it('gives different files different keys', () => {
    const other = DROPBOX_URL.replace('hardcore_rawstyle_mix.MP3', 'another-mix.mp3');
    expect(offlineCacheKey(other, 'https://ayyi.example')).not.toBe(
      offlineCacheKey(DROPBOX_URL, 'https://ayyi.example'),
    );
  });

  it('stays on our own origin even for cross-origin audio', () => {
    expect(new URL(offlineCacheKey(DROPBOX_URL, 'https://ayyi.example')).origin).toBe(
      'https://ayyi.example',
    );
  });

  it('falls back to a placeholder key for unparseable URLs', () => {
    expect(offlineCacheKey('not a url', 'https://ayyi.example')).toBe(
      'https://ayyi.example/offline-audio/unknown.mp3',
    );
  });
});

describe('parseRangeHeader', () => {
  const SIZE = 1000;

  it('parses a bounded range', () => {
    expect(parseRangeHeader('bytes=0-99', SIZE)).toEqual({ start: 0, end: 99 });
    expect(parseRangeHeader('bytes=500-599', SIZE)).toEqual({ start: 500, end: 599 });
  });

  it('parses an open-ended range to the end of file', () => {
    expect(parseRangeHeader('bytes=900-', SIZE)).toEqual({ start: 900, end: 999 });
  });

  it('parses a suffix range (last N bytes)', () => {
    expect(parseRangeHeader('bytes=-200', SIZE)).toEqual({ start: 800, end: 999 });
    expect(parseRangeHeader('bytes=-5000', SIZE)).toEqual({ start: 0, end: 999 });
  });

  it('clamps an end past the file size', () => {
    expect(parseRangeHeader('bytes=990-5000', SIZE)).toEqual({ start: 990, end: 999 });
  });

  it('reports unsatisfiable when the start is past the end', () => {
    expect(parseRangeHeader('bytes=1000-', SIZE)).toBe('unsatisfiable');
    expect(parseRangeHeader('bytes=1500-1600', SIZE)).toBe('unsatisfiable');
  });

  it('returns null for missing or malformed ranges', () => {
    expect(parseRangeHeader(null, SIZE)).toBeNull();
    expect(parseRangeHeader('', SIZE)).toBeNull();
    expect(parseRangeHeader('bytes=-', SIZE)).toBeNull();
    expect(parseRangeHeader('bytes=abc-def', SIZE)).toBeNull();
    expect(parseRangeHeader('items=0-10', SIZE)).toBeNull();
    expect(parseRangeHeader('bytes=600-500', SIZE)).toBeNull();
    expect(parseRangeHeader('bytes=-0', SIZE)).toBeNull();
    expect(parseRangeHeader('bytes=0-99', 0)).toBeNull();
  });
});

describe('downloadProgressPercent', () => {
  it('computes a clamped whole percent', () => {
    expect(downloadProgressPercent(0, 1000)).toBe(0);
    expect(downloadProgressPercent(250, 1000)).toBe(25);
    expect(downloadProgressPercent(999, 1000)).toBe(99);
    expect(downloadProgressPercent(1000, 1000)).toBe(100);
    expect(downloadProgressPercent(1500, 1000)).toBe(100);
  });

  it('is indeterminate when total size is unknown', () => {
    expect(downloadProgressPercent(500, 0)).toBeNull();
    expect(downloadProgressPercent(500, Number.NaN)).toBeNull();
    expect(downloadProgressPercent(-1, 1000)).toBeNull();
  });
});

describe('idleOfflineState', () => {
  it('starts idle with no progress or error', () => {
    expect(idleOfflineState()).toEqual({ status: 'idle', progress: null, error: null });
  });
});
