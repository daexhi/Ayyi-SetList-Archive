/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Setlist } from '../types';
import {
  DOWNLOAD_COMPLETE_MESSAGE,
  DOWNLOAD_ERROR_MESSAGE,
  DOWNLOAD_PROGRESS_MESSAGE,
  DOWNLOAD_REQUEST_MESSAGE,
  downloadProgressPercent,
  idleOfflineState,
  isAudioDownloaded,
  offlineCacheKey,
  removeAudioDownload,
  type OfflineDownloadState,
} from '../lib/offlineAudio';

interface ServiceWorkerDownloadMessage {
  type?: string;
  id?: string;
  loaded?: number;
  total?: number;
  progress?: number | null;
  message?: string;
}

const NOT_READY_MESSAGE = "Offline isn't ready yet — reopen the app and try again.";
const UNSUPPORTED_MESSAGE = "Offline downloads aren't supported in this browser.";
const NO_STORAGE_MESSAGE = 'Not enough device storage to download this mix.';

/**
 * Per-track offline download state for the mobile PWA.
 *
 * Downloaded state is derived from Cache Storage on mount (so it survives
 * reloads), downloads run inside the service worker (it streams the file
 * into the audio cache and posts progress back), and nothing is ever
 * cached automatically — only a tap on a track's download button starts one.
 */
export function useOfflineDownloads(setlists: readonly Setlist[]): {
  offlineStates: Record<string, OfflineDownloadState>;
  toggleDownload: (setlist: Setlist) => void;
} {
  const [states, setStates] = useState<Record<string, OfflineDownloadState>>(() =>
    Object.fromEntries(setlists.map((setlist) => [setlist.id, idleOfflineState()])),
  );
  const statesRef = useRef(states);
  statesRef.current = states;

  const patchState = useCallback((id: string, patch: Partial<OfflineDownloadState>) => {
    setStates((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? idleOfflineState()), ...patch },
    }));
  }, []);

  // Derive downloaded state from Cache Storage (persisted across reloads).
  useEffect(() => {
    let cancelled = false;
    for (const setlist of setlists) {
      void isAudioDownloaded(setlist.audioUrl).then((downloaded) => {
        if (!cancelled && downloaded) {
          patchState(setlist.id, { status: 'downloaded', progress: 100, error: null });
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [setlists, patchState]);

  // Progress / completion / failure reports from the service worker.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent<ServiceWorkerDownloadMessage>) => {
      const data = event.data;
      if (!data || typeof data.id !== 'string') return;
      if (data.type === DOWNLOAD_PROGRESS_MESSAGE) {
        if (statesRef.current[data.id]?.status !== 'downloading') return;
        patchState(data.id, {
          status: 'downloading',
          progress:
            typeof data.progress === 'number'
              ? data.progress
              : downloadProgressPercent(data.loaded ?? 0, data.total ?? 0),
          error: null,
        });
      } else if (data.type === DOWNLOAD_COMPLETE_MESSAGE) {
        patchState(data.id, { status: 'downloaded', progress: 100, error: null });
      } else if (data.type === DOWNLOAD_ERROR_MESSAGE) {
        patchState(data.id, {
          status: 'error',
          progress: null,
          error: data.message ?? 'Download failed. Check your connection and try again.',
        });
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [patchState]);

  const toggleDownload = useCallback(
    (setlist: Setlist) => {
      const current = statesRef.current[setlist.id] ?? idleOfflineState();
      if (current.status === 'downloading') return;

      if (current.status === 'downloaded') {
        void removeAudioDownload(setlist.audioUrl)
          .then(() => patchState(setlist.id, idleOfflineState()))
          .catch(() =>
            patchState(setlist.id, {
              status: 'error',
              progress: null,
              error: 'Could not remove the offline download.',
            }),
          );
        return;
      }

      if (typeof caches === 'undefined' || !('serviceWorker' in navigator)) {
        patchState(setlist.id, { status: 'error', progress: null, error: UNSUPPORTED_MESSAGE });
        return;
      }
      const controller = navigator.serviceWorker.controller;
      if (!controller) {
        patchState(setlist.id, { status: 'error', progress: null, error: NOT_READY_MESSAGE });
        return;
      }

      patchState(setlist.id, { status: 'downloading', progress: null, error: null });
      void (async () => {
        // Best-effort: ask for persistent storage so downloaded tracks are
        // not evicted first under storage pressure, and refuse to start
        // when the device is nearly full (the worker re-checks against the
        // real file size once Content-Length is known).
        try {
          await navigator.storage?.persist?.();
        } catch {
          /* persistence is a hint, never a blocker */
        }
        try {
          const estimate = await navigator.storage?.estimate?.();
          if (estimate && estimate.quota && estimate.quota - (estimate.usage ?? 0) < 10_000_000) {
            patchState(setlist.id, {
              status: 'error',
              progress: null,
              error: NO_STORAGE_MESSAGE,
            });
            return;
          }
        } catch {
          /* quota unknown — the worker checks again with the real size */
        }
        controller.postMessage({
          type: DOWNLOAD_REQUEST_MESSAGE,
          id: setlist.id,
          audioUrl: setlist.audioUrl,
          cacheKey: offlineCacheKey(setlist.audioUrl),
        });
      })();
    },
    [patchState],
  );

  return { offlineStates: states, toggleDownload };
}
