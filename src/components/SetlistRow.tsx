/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Clock, Pause, Play } from 'lucide-react';
import type { Setlist } from '../types';
import { normalizeGenres } from '../lib/playerUtils';

interface SetlistRowProps {
  setlist: Setlist;
  /** Resolved duration label; undefined means metadata has not loaded yet. */
  displayDuration?: string;
  isCurrent: boolean;
  isPlaying: boolean;
  hasError: boolean;
  /** 0..1 playback progress for the current row, otherwise null. */
  progress: number | null;
  playCount?: number;
  onPlay: (setlist: Setlist) => void;
  onVisible: (setlist: Setlist) => void;
}

export default function SetlistRow({
  setlist,
  displayDuration,
  isCurrent,
  isPlaying,
  hasError,
  progress,
  playCount = 0,
  onPlay,
  onVisible,
}: SetlistRowProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const node = rowRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      onVisible(setlist);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onVisible(setlist);
          observer.disconnect();
        }
      },
      { rootMargin: '120px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
    // Visible-arrival is a one-shot lazy load per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const meta = [
    setlist.bpm ? `${setlist.bpm} BPM` : null,
    setlist.year ? String(setlist.year) : null,
    playCount > 0 ? `Played ${playCount}x` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <motion.div
      ref={rowRef}
      layout={!reduceMotion}
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduceMotion ? undefined : { opacity: 0, y: 8 }}
      transition={{ duration: 0.2 }}
      className="relative mb-2 last:mb-0"
    >
      <button
        type="button"
        onClick={() => onPlay(setlist)}
        aria-pressed={isCurrent}
        aria-label={`${isCurrent && isPlaying ? 'Pause' : 'Play'} ${setlist.title}`}
        className={`y2k-setlist-row group flex w-full items-center gap-4 px-4 py-3.5 rounded-xl text-left ${
          isCurrent ? 'y2k-setlist-row-current' : ''
        }`}
      >
        <span
          className="y2k-setlist-icon w-11 h-11 flex items-center justify-center relative shrink-0"
          aria-hidden="true"
        >
          <span className="absolute inset-0 bg-gradient-to-br from-neon-purple to-neon-cyan rounded opacity-20 group-hover:opacity-30" />
          {isCurrent && isPlaying ? (
            <span className="relative z-10 flex items-end gap-[3px] h-5" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <span key={i} className="eq-bar" style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </span>
          ) : isCurrent ? (
            <Pause className="w-5 h-5 text-neon-cyan relative z-10" aria-hidden="true" />
          ) : (
            <Play
              className="w-5 h-5 relative z-10 text-zinc-300 group-hover:text-white"
              aria-hidden="true"
            />
          )}
        </span>

        <span className="flex-1 min-w-0 flex flex-col justify-center">
          <span
            className={`y2k-setlist-title truncate ${isCurrent ? 'y2k-setlist-title-current' : ''}`}
          >
            {setlist.title}
          </span>
          <span className="y2k-setlist-tags mt-0.5 block truncate">
            {normalizeGenres(setlist.tags).join(' / ')}
            {meta ? ` · ${meta}` : ''}
          </span>
          {hasError ? (
            <span className="mt-1 block text-[11px] font-medium text-red-300">
              This mix is unavailable — tap to try again
            </span>
          ) : null}
        </span>

        <span
          className="y2k-setlist-duration flex items-center gap-1.5 flex-shrink-0"
          aria-hidden="true"
        >
          <Clock className="w-3 h-3" aria-hidden="true" />
          {displayDuration ? (
            <span className="whitespace-nowrap">{displayDuration}</span>
          ) : (
            <span className="duration-loading whitespace-nowrap">--:--</span>
          )}
        </span>
      </button>
      {progress !== null ? (
        <span
          aria-hidden="true"
          className="absolute bottom-0 left-3 right-3 h-[3px] rounded bg-white/10 overflow-hidden"
        >
          <span
            className="block h-full bg-gradient-to-r from-neon-purple to-neon-cyan"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </span>
      ) : null}
    </motion.div>
  );
}
