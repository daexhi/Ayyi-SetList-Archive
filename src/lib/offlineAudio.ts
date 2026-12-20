/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Per-track offline downloads for the installed mobile PWA.
 *
 * A downloaded track lives in a dedicated Cache Storage bucket
 * (AUDIO_CACHE_NAME — keep it in sync with public/sw.js, which serves
 * playback from it). The cache key is STABLE: it is derived from the
 * audio URL *pathname* on our own origin, ignoring the Dropbox signature
 * query (`rlkey` / `st`), so a rotated or expired signed URL still hits
 * the cached copy (until the user removes it or the browser evicts it).
 * The service worker derives the same key for incoming playback requests.
 */
export const AUDIO_CACHE_NAME = 'ayyi-audio-v1';
export const OFFLINE_AUDIO_PATH_PREFIX = '/offline-audio';

/** Service-worker message types for download progress (see public/sw.js). */
export const DOWNLOAD_REQUEST_MESSAGE = 'AYYI_DOWNLOAD_AUDIO';
export const DOWNLOAD_PROGRESS_MESSAGE = 'AYYI_DOWNLOAD_PROGRESS';
export const DOWNLOAD_COMPLETE_MESSAGE = 'AYYI_DOWNLOAD_COMPLETE';
export const DOWNLOAD_ERROR_MESSAGE = 'AYYI_DOWNLOAD_ERROR';

export type OfflineDownloadStatus = 'idle' | 'downloading' | 'downloaded' | 'error';

export interface OfflineDownloadState {
  status: OfflineDownloadStatus;
  /** 0..100 while downloading (null = indeterminate), 100 when downloaded. */
  progress: number | null;
  error: string | null;
}

export function idleOfflineState(): OfflineDownloadState {
  return { status: 'idle', progress: null, error: null };
}

/**
 * Stable per-track cache key on our own origin, derived from the audio
 * URL pathname only (signature query ignored). Two signed URLs for the
 * same file therefore map to the same key.
 */
export function offlineCacheKey(audioUrl: string, origin?: string): string {
  const base = origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  try {
    const url = new URL(audioUrl);
    const path = url.pathname.replace(/^\/+/, '');
    return `${base}${OFFLINE_AUDIO_PATH_PREFIX}/${path}`;
  } catch {
    return `${base}${OFFLINE_AUDIO_PATH_PREFIX}/unknown.mp3`;
  }
}

export interface ByteRange {
  start: number;
  end: number;
}

/**
 * Parse a single HTTP byte-range header against a known total size.
 * Returns null when there is no usable range, 'unsatisfiable' when the
 * range starts past the end of the file (caller answers 416).
 */
export function parseRangeHeader(
  range: string | null,
  size: number,
): ByteRange | 'unsatisfiable' | null {
  if (!range || !Number.isFinite(size) || size <= 0) return null;
  const match = range.match(/^bytes=(\d*)-(\d*)$/);
  if (!match) return null;
  const [, startPart, endPart] = match;
  if (startPart === '' && endPart === '') return null;
  if (startPart === '') {
    // Suffix range: last N bytes.
    const suffix = Number.parseInt(endPart, 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number.parseInt(startPart, 10);
  if (!Number.isFinite(start) || start < 0) return null;
  if (start >= size) return 'unsatisfiable';
  if (endPart === '') return { start, end: size - 1 };
  const end = Number.parseInt(endPart, 10);
  if (!Number.isFinite(end) || end < start) return null;
  return { start, end: Math.min(end, size - 1) };
}

/** Whole-percent download progress, or null when total size is unknown. */
export function downloadProgressPercent(loaded: number, total: number): number | null {
  if (!Number.isFinite(loaded) || !Number.isFinite(total) || total <= 0 || loaded < 0) {
    return null;
  }
  return Math.min(100, Math.floor((loaded / total) * 100));
}

/** True when this track's audio is present in the offline cache. */
export async function isAudioDownloaded(audioUrl: string): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const match = await cache.match(offlineCacheKey(audioUrl));
    return match !== undefined;
  } catch {
    return false;
  }
}

/** Remove this track's cached audio entry (no-op when absent). */
export async function removeAudioDownload(audioUrl: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  const cache = await caches.open(AUDIO_CACHE_NAME);
  await cache.delete(offlineCacheKey(audioUrl));
}
