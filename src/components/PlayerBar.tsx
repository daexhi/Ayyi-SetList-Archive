/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  Disc,
  Loader2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { PlayerState } from '../types';
import { formatTime, normalizeGenres } from '../lib/playerUtils';

interface PlayerBarProps {
  player: PlayerState;
  onToggle: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeek: (seconds: number) => void;
  onSkip: (offset: number) => void;
  onVolume: (value: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
}

export default function PlayerBar({
  player,
  onToggle,
  onNext,
  onPrevious,
  onSeek,
  onSkip,
  onVolume,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
}: PlayerBarProps) {
  const reduceMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const {
    currentSetlist,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    volume,
    muted,
    shuffle,
    repeat,
  } = player;
  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const genreLabel = normalizeGenres(currentSetlist.tags).join(' / ');

  const repeatLabel =
    repeat === 'one' ? 'Repeat one mix' : repeat === 'all' ? 'Repeat all mixes' : 'Repeat off';

  const transport = (
    <>
      <button
        type="button"
        onClick={onToggleShuffle}
        aria-pressed={shuffle}
        aria-label="Shuffle playback order"
        title="Shuffle"
        className={`transport-skip transport-compact ${shuffle ? 'ring-2 ring-neon-cyan' : ''}`}
      >
        <Shuffle className="w-6 h-6" strokeWidth={2.5} aria-hidden="true" />
        {shuffle ? (
          <span
            aria-hidden="true"
            className="absolute bottom-[3px] left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-cyan-700"
          />
        ) : null}
      </button>
      <button
        type="button"
        onClick={onPrevious}
        className="transport-skip transport-compact"
        aria-label="Previous track"
        title="Previous track (P)"
      >
        <SkipBack className="w-6 h-6 fill-current" strokeWidth={2.2} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => onSkip(-10)}
        className="transport-skip transport-compact"
        aria-label="Back 10 seconds"
        title="Back 10 seconds"
      >
        <span className="relative grid h-7 w-7 place-items-center" aria-hidden="true">
          <RotateCcw className="h-7 w-7" strokeWidth={2.3} aria-hidden="true" />
          <span className="skip-seconds-label">10</span>
        </span>
      </button>
      <motion.button
        type="button"
        onClick={onToggle}
        whileTap={reduceMotion ? undefined : { scale: 0.94 }}
        className="transport-primary hover:scale-105 transition-transform"
        aria-label={isBuffering ? 'Loading audio' : isPlaying ? 'Pause' : 'Play'}
      >
        {isBuffering ? (
          <Loader2 className="w-7 h-7 animate-spin" strokeWidth={2.4} aria-hidden="true" />
        ) : isPlaying ? (
          <Pause className="w-7 h-7 fill-current" strokeWidth={2} aria-hidden="true" />
        ) : (
          <Play className="w-7 h-7 fill-current ml-0.5" strokeWidth={2} aria-hidden="true" />
        )}
      </motion.button>
      <button
        type="button"
        onClick={() => onSkip(10)}
        className="transport-skip transport-compact"
        aria-label="Forward 10 seconds"
        title="Forward 10 seconds"
      >
        <span className="relative grid h-7 w-7 place-items-center" aria-hidden="true">
          <RotateCw className="h-7 w-7" strokeWidth={2.3} aria-hidden="true" />
          <span className="skip-seconds-label">10</span>
        </span>
      </button>
      <button
        type="button"
        onClick={onNext}
        className="transport-skip transport-compact"
        aria-label="Next track"
        title="Next track (N)"
      >
        <SkipForward className="w-6 h-6 fill-current" strokeWidth={2.2} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={onCycleRepeat}
        aria-pressed={repeat !== 'off'}
        aria-label={`${repeatLabel} — tap to change`}
        title={repeatLabel}
        className={`transport-skip transport-compact ${repeat !== 'off' ? 'ring-2 ring-neon-cyan' : ''}`}
      >
        <Repeat className="w-6 h-6" strokeWidth={2.5} aria-hidden="true" />
        {repeat !== 'off' ? (
          <span
            aria-hidden="true"
            className="absolute bottom-[3px] left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-cyan-700"
          />
        ) : null}
        {repeat === 'one' ? (
          <span
            aria-hidden="true"
            className="absolute right-[3px] top-[2px] text-[10px] font-black leading-none text-cyan-800"
          >
            1
          </span>
        ) : null}
      </button>
    </>
  );

  const seekBar = (
    <div className="w-full flex items-center gap-2 md:gap-3">
      <span
        className="text-xs font-mono text-zinc-100 w-10 text-right tabular-nums"
        aria-hidden="true"
      >
        {formatTime(currentTime)}
      </span>
      <div className="relative flex-1 h-5 flex items-center">
        <input
          type="range"
          aria-label="Playback position"
          min={0}
          max={duration || 100}
          step={0.1}
          value={currentTime}
          onChange={(event) => onSeek(Number.parseFloat(event.target.value))}
          className="player-range w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer relative z-10"
        />
        <div
          aria-hidden="true"
          className="absolute left-0 h-1.5 bg-gradient-to-r from-neon-purple to-neon-cyan pointer-events-none rounded-full"
          style={{
            width: `${progress * 100}%`,
            boxShadow: isPlaying ? '0 0 10px rgba(0, 242, 255, 0.4)' : 'none',
          }}
        />
      </div>
      <span className="text-xs font-mono text-zinc-100 w-10 tabular-nums" aria-hidden="true">
        -{formatTime(Math.max(0, duration - currentTime))}
      </span>
    </div>
  );

  const volumeControl = (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={onToggleMute}
        aria-pressed={muted}
        aria-label={muted ? 'Unmute' : 'Mute'}
        className="transport-skip"
      >
        {muted || volume === 0 ? (
          <VolumeX className="w-6 h-6" strokeWidth={2.4} aria-hidden="true" />
        ) : (
          <Volume2 className="w-6 h-6" strokeWidth={2.4} aria-hidden="true" />
        )}
      </button>
      <input
        type="range"
        aria-label="Volume"
        min={0}
        max={1}
        step={0.01}
        value={muted ? 0 : volume}
        onChange={(event) => onVolume(Number.parseFloat(event.target.value))}
        className="player-range w-24 h-1 bg-zinc-700 rounded-full appearance-none cursor-pointer"
      />
    </div>
  );

  return (
    <motion.div
      initial={reduceMotion ? false : { y: 100 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.3 }}
      className="y2k-player-deck fixed bottom-0 inset-x-0 z-50 px-3 py-3 md:px-8 md:py-4"
      role="region"
      aria-label="Audio player"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 md:flex-row md:items-center md:gap-6">
        <div className="flex min-w-0 items-center gap-3 md:w-60 md:shrink-0">
          <div
            className="y2k-record-tile relative h-10 w-10 shrink-0 overflow-hidden rounded-lg md:h-12 md:w-12"
            aria-hidden="true"
          >
            <Disc
              className={`absolute inset-0 m-auto h-5 w-5 text-white md:h-6 md:w-6 ${isPlaying ? 'animate-spin-slow' : ''}`}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="y2k-player-title truncate text-xs font-bold md:text-sm">
              {currentSetlist.title}
            </p>
            <p className="y2k-player-tags truncate text-[11px] uppercase tracking-widest">
              {genreLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            aria-label={expanded ? 'Close volume controls' : 'Open volume controls'}
            className="transport-skip player-expand-toggle md:hidden"
          >
            {expanded ? (
              <ChevronDown className="h-6 w-6" strokeWidth={2.4} aria-hidden="true" />
            ) : (
              <ChevronUp className="h-6 w-6" strokeWidth={2.4} aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2 md:gap-1.5">
          <div className="flex items-center justify-center gap-1 sm:gap-2 md:gap-3">
            {transport}
          </div>
          {seekBar}
        </div>

        <div className="hidden md:block md:shrink-0">{volumeControl}</div>
      </div>

      {expanded ? (
        <div className="mx-auto mt-2 flex max-w-7xl justify-center md:hidden">{volumeControl}</div>
      ) : null}
    </motion.div>
  );
}
