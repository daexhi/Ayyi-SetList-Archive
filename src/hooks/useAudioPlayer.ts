/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { SETLISTS, getSetlistById } from '../data/setlists';
import type { PlayerState, Setlist } from '../types';
import {
  clampSeek,
  formatTime,
  nextIndex,
  parseTrackHash,
  prevIndex,
  shuffleIndex,
} from '../lib/playerUtils';

const STORAGE_KEYS = {
  track: 'ayyi:lastTrackId',
  position: 'ayyi:position',
  volume: 'ayyi:volume',
  shuffle: 'ayyi:shuffle',
  repeat: 'ayyi:repeat',
  playCounts: 'ayyi:playCounts',
} as const;

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable (private mode) — playback still works */
  }
}

function readNumber(key: string, fallback: number): number {
  const raw = readStorage(key);
  const parsed = raw === null ? Number.NaN : Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function initialTrackId(): string {
  const fromHash = parseTrackHash(window.location.hash);
  if (fromHash && getSetlistById(fromHash)) return fromHash;
  const saved = readStorage(STORAGE_KEYS.track);
  if (saved && getSetlistById(saved)) return saved;
  return SETLISTS[0].id;
}

export interface UseAudioPlayerResult {
  player: PlayerState;
  analyser: AnalyserNode | null;
  actualDurations: Record<string, string>;
  playCounts: Record<string, number>;
  resumePrompt: { position: number } | null;
  confirmResume: () => void;
  dismissResume: () => void;
  playTrack: (setlist: Setlist) => Promise<void>;
  togglePlay: (setlist?: Setlist) => Promise<void>;
  selectTrack: (id: string, autoplay?: boolean) => void;
  playNext: () => void;
  playPrevious: () => void;
  seekTo: (seconds: number) => void;
  skipBy: (offset: number) => void;
  setVolume: (value: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  retryCurrent: () => Promise<void>;
  loadDuration: (setlist: Setlist) => void;
}

export function useAudioPlayer(
  audioRef: RefObject<HTMLAudioElement | null>,
  orderIds: string[],
): UseAudioPlayerResult {
  const [currentId, setCurrentId] = useState<string>(() => initialTrackId());
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [volume, setVolumeState] = useState<number>(() => {
    const saved = readNumber(STORAGE_KEYS.volume, 0.8);
    return Math.min(1, Math.max(0, saved));
  });
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(() => readStorage(STORAGE_KEYS.shuffle) === '1');
  const [repeat, setRepeat] = useState<PlayerState['repeat']>(() => {
    const saved = readStorage(STORAGE_KEYS.repeat);
    return saved === 'all' || saved === 'one' ? saved : 'off';
  });
  const [error, setError] = useState<PlayerState['error']>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [actualDurations, setActualDurations] = useState<Record<string, string>>({});
  const [playCounts, setPlayCounts] = useState<Record<string, number>>(() => {
    try {
      const raw = readStorage(STORAGE_KEYS.playCounts);
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });
  const [resumePrompt, setResumePrompt] = useState<{ position: number } | null>(() => {
    const savedTrack = readStorage(STORAGE_KEYS.track);
    const savedPosition = readNumber(STORAGE_KEYS.position, 0);
    const hashId = parseTrackHash(window.location.hash);
    if (!hashId && savedTrack && savedPosition > 5) return { position: savedPosition };
    return null;
  });

  const audioContextRef = useRef<AudioContext | null>(null);
  const loadedIdRef = useRef<string | null>(null);
  const orderRef = useRef(orderIds);
  orderRef.current = orderIds;
  const currentIdRef = useRef(currentId);
  currentIdRef.current = currentId;
  const repeatRef = useRef(repeat);
  repeatRef.current = repeat;
  const shuffleRef = useRef(shuffle);
  shuffleRef.current = shuffle;
  const pendingSeekRef = useRef<number | null>(null);
  const durationRequestedRef = useRef<Set<string>>(new Set());
  const lastSavedPositionRef = useRef(0);

  const currentSetlist = getSetlistById(currentId) ?? SETLISTS[0];

  // Restore a saved position when the saved track is the initial one.
  useEffect(() => {
    const savedTrack = readStorage(STORAGE_KEYS.track);
    const savedPosition = readNumber(STORAGE_KEYS.position, 0);
    if (savedTrack === currentId && savedPosition > 5) {
      pendingSeekRef.current = savedPosition;
    }
    // Mount only: initial track is fixed by initialTrackId().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const initAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || audioContextRef.current) return;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      const ctx = new Ctor();
      const node = ctx.createAnalyser();
      node.fftSize = 256;
      // Lower than the 0.8 default: less temporal smearing in the byte data
      // itself, so per-bar valleys and bass envelope troughs survive.
      node.smoothingTimeConstant = 0.62;
      const source = ctx.createMediaElementSource(audio);
      source.connect(node);
      node.connect(ctx.destination);
      audioContextRef.current = ctx;
      setAnalyser(node);
    } catch {
      // Analyser is optional: if CORS or the browser rejects it, audio still plays.
      audioContextRef.current = null;
    }
  }, [audioRef]);

  const persistPosition = useCallback((seconds: number) => {
    writeStorage(STORAGE_KEYS.position, String(Math.floor(seconds)));
    lastSavedPositionRef.current = seconds;
  }, []);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.track, currentId);
  }, [currentId]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.volume, String(volume));
  }, [volume]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.shuffle, shuffle ? '1' : '0');
  }, [shuffle]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.repeat, repeat);
  }, [repeat]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.playCounts, JSON.stringify(playCounts));
  }, [playCounts]);

  // Apply the initial volume (and every later change) to the element itself.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
    audio.muted = muted;
  }, [audioRef, volume, muted]);

  const playTrackById = useCallback(
    async (id: string): Promise<void> => {
      const audio = audioRef.current;
      const target = getSetlistById(id);
      if (!audio || !target) return;
      initAudio();
      if (audioContextRef.current?.state === 'suspended') {
        void audioContextRef.current.resume();
      }
      if (loadedIdRef.current !== id) {
        audio.src = target.audioUrl;
        loadedIdRef.current = id;
        setCurrentId(id);
        setCurrentTime(0);
        setDurationSec(0);
      }
      setError(null);
      setIsBuffering(true);
      try {
        await audio.play();
        setIsPlaying(true);
        setPlayCounts((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
      } catch {
        setIsPlaying(false);
        setError({ trackId: id, message: 'Audio failed to play.' });
      } finally {
        setIsBuffering(false);
      }
    },
    [audioRef, initAudio],
  );

  const playTrack = useCallback((setlist: Setlist) => playTrackById(setlist.id), [playTrackById]);

  const togglePlay = useCallback(
    async (setlist?: Setlist): Promise<void> => {
      const audio = audioRef.current;
      if (!audio) return;
      if (setlist && setlist.id !== currentIdRef.current) {
        await playTrackById(setlist.id);
        return;
      }
      if (isPlaying) {
        audio.pause();
        persistPosition(audio.currentTime);
        setIsPlaying(false);
        return;
      }
      await playTrackById(currentIdRef.current);
    },
    [audioRef, isPlaying, persistPosition, playTrackById],
  );

  const selectTrack = useCallback(
    (id: string, autoplay = false) => {
      const audio = audioRef.current;
      const target = getSetlistById(id);
      if (!target) return;
      setCurrentId(id);
      setError(null);
      setCurrentTime(0);
      setDurationSec(0);
      setIsPlaying(false);
      if (audio) {
        audio.pause();
        if (loadedIdRef.current !== id) {
          audio.src = target.audioUrl;
          loadedIdRef.current = id;
          audio.load();
        }
      }
      if (autoplay) void playTrackById(id);
    },
    [audioRef, playTrackById],
  );

  const advance = useCallback(
    (fromEnded: boolean): void => {
      const order = orderRef.current;
      if (order.length === 0) return;
      const currentIndex = order.indexOf(currentIdRef.current);
      let targetIndex = -1;
      if (shuffleRef.current && order.length > 1) {
        targetIndex = shuffleIndex(Math.max(0, currentIndex), order.length);
      } else {
        targetIndex = nextIndex(
          Math.max(0, currentIndex),
          order.length,
          fromEnded ? repeatRef.current : 'all',
        );
      }
      if (targetIndex === -1 || 0 > targetIndex) {
        setIsPlaying(false);
        return;
      }
      const nextId = order[targetIndex];
      if (nextId) void playTrackById(nextId);
    },
    [playTrackById],
  );
  const advanceRef = useRef(advance);
  advanceRef.current = advance;

  const playNext = useCallback(() => advance(false), [advance]);

  const playPrevious = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const order = orderRef.current;
    if (order.length === 0) return;
    const currentIndex = order.indexOf(currentIdRef.current);
    const target = order[prevIndex(Math.max(0, currentIndex), order.length)];
    if (target) void playTrackById(target);
  }, [audioRef, playTrackById]);

  const seekTo = useCallback(
    (seconds: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      const next = clampSeek(seconds, audio.duration || durationSec);
      audio.currentTime = next;
      setCurrentTime(next);
    },
    [audioRef, durationSec],
  );

  const skipBy = useCallback(
    (offset: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      seekTo(audio.currentTime + offset);
    },
    [audioRef, seekTo],
  );

  const setVolume = useCallback((value: number) => {
    setVolumeState(Math.min(1, Math.max(0, value)));
  }, []);

  const toggleMute = useCallback(() => setMuted((prev) => !prev), []);
  const toggleShuffle = useCallback(() => setShuffle((prev) => !prev), []);
  const cycleRepeat = useCallback(() => {
    setRepeat((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const retryCurrent = useCallback(async () => {
    const audio = audioRef.current;
    const target = getSetlistById(currentIdRef.current);
    if (!audio || !target) return;
    audio.src = target.audioUrl;
    audio.load();
    loadedIdRef.current = target.id;
    await playTrackById(target.id);
  }, [audioRef, playTrackById]);

  const loadDuration = useCallback((setlist: Setlist) => {
    if (setlist.duration) return;
    if (durationRequestedRef.current.has(setlist.id)) return;
    durationRequestedRef.current.add(setlist.id);
    const probe = new Audio();
    probe.crossOrigin = 'anonymous';
    probe.preload = 'metadata';
    probe.src = setlist.audioUrl;
    const cleanup = () => {
      probe.removeEventListener('loadedmetadata', onLoaded);
      probe.removeEventListener('error', onError);
    };
    const onLoaded = () => {
      if (Number.isFinite(probe.duration)) {
        setActualDurations((prev) => ({ ...prev, [setlist.id]: formatTime(probe.duration) }));
      }
      cleanup();
    };
    const onError = () => cleanup();
    probe.addEventListener('loadedmetadata', onLoaded);
    probe.addEventListener('error', onError);
  }, []);

  const confirmResume = useCallback(() => {
    const audio = audioRef.current;
    const position = pendingSeekRef.current;
    if (audio && position !== null) {
      const next = clampSeek(position, audio.duration || 0);
      audio.currentTime = next;
      setCurrentTime(next);
    }
    setResumePrompt(null);
  }, [audioRef]);

  const dismissResume = useCallback(() => {
    pendingSeekRef.current = null;
    setResumePrompt(null);
  }, []);

  // Wire audio element events once.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
      if (Math.abs(audio.currentTime - lastSavedPositionRef.current) > 4) {
        persistPosition(audio.currentTime);
      }
    };
    const onLoadedMetadata = () => {
      setDurationSec(audio.duration);
      const id = currentIdRef.current;
      if (id && Number.isFinite(audio.duration)) {
        setActualDurations((prev) =>
          prev[id] ? prev : { ...prev, [id]: formatTime(audio.duration) },
        );
      }
      const pending = pendingSeekRef.current;
      if (pending !== null) {
        audio.currentTime = clampSeek(pending, audio.duration);
        pendingSeekRef.current = null;
      }
    };
    const onEnded = () => {
      persistPosition(0);
      if (repeatRef.current === 'one') {
        audio.currentTime = 0;
        void playTrackById(currentIdRef.current);
        return;
      }
      advanceRef.current(true);
    };
    const onError = () => {
      if (!audio.getAttribute('src') && !audio.currentSrc) return;
      setIsPlaying(false);
      setIsBuffering(false);
      setError({ trackId: currentIdRef.current, message: 'Audio failed to load.' });
    };
    const onWaiting = () => setIsBuffering(true);
    const onPlaying = () => {
      setIsBuffering(false);
      setIsPlaying(true);
    };
    const onPause = () => setIsPlaying(false);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      persistPosition(audio.currentTime);
      audioContextRef.current?.close().catch(() => undefined);
      audioContextRef.current = null;
    };
  }, [audioRef, persistPosition, playTrackById]);

  // Media Session API for lock-screen / headphone controls.
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentSetlist.title,
      artist: 'Ayyi',
      album: 'Ayyi SetList Archive',
    });
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    const setHandler = (name: MediaSessionAction, handler: (() => void) | null) => {
      try {
        navigator.mediaSession.setActionHandler(name, handler);
      } catch {
        /* action unsupported on this platform */
      }
    };
    setHandler('play', () => void togglePlay());
    setHandler('pause', () => {
      audioRef.current?.pause();
      setIsPlaying(false);
    });
    setHandler('previoustrack', () => playPrevious());
    setHandler('nexttrack', () => playNext());
    setHandler('seekbackward', () => skipBy(-10));
    setHandler('seekforward', () => skipBy(10));
    setHandler('stop', () => {
      audioRef.current?.pause();
      setIsPlaying(false);
    });
  }, [audioRef, currentSetlist.title, isPlaying, playNext, playPrevious, skipBy, togglePlay]);

  const player: PlayerState = {
    currentSetlist,
    isPlaying,
    isBuffering,
    currentTime,
    duration: durationSec,
    volume,
    muted,
    shuffle,
    repeat,
    error,
  };

  return {
    player,
    analyser,
    actualDurations,
    playCounts,
    resumePrompt,
    confirmResume,
    dismissResume,
    playTrack,
    togglePlay,
    selectTrack,
    playNext,
    playPrevious,
    seekTo,
    skipBy,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    retryCurrent,
    loadDuration,
  };
}
