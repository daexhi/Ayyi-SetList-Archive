/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AudioWaveform,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Disc,
  Loader2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import type { AccentTheme, PlayerState, VisualizerMode } from '../types';
import { formatTime } from '../lib/playerUtils';

interface PlayerBarProps {
  player: PlayerState;
  accent: AccentTheme;
  visualizerMode: VisualizerMode;
  onToggle: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeek: (seconds: number) => void;
  onSkip: (offset: number) => void;
  onVolume: (value: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onAccent: (accent: AccentTheme) => void;
  onVisualizerMode: (mode: VisualizerMode) => void;
  onShare: () => Promise<boolean>;
}

const ACCENTS: { id: AccentTheme; label: string; color: string }[] = [
  { id: 'cyan', label: 'Tema cyan', color: '#00f2ff' },
  { id: 'violet', label: 'Tema violet', color: '#bc13fe' },
  { id: 'pink', label: 'Tema pink', color: '#ff00ff' },
];

const MODES: { id: VisualizerMode; label: string; Icon: typeof BarChart3 }[] = [
  { id: 'bars', label: 'Mode visualizer bars', Icon: BarChart3 },
  { id: 'waveform', label: 'Mode visualizer waveform', Icon: AudioWaveform },
  { id: 'radial', label: 'Mode visualizer radial', Icon: Waves },
];

export default function PlayerBar({
  player,
  accent,
  visualizerMode,
  onToggle,
  onNext,
  onPrevious,
  onSeek,
  onSkip,
  onVolume,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onAccent,
  onVisualizerMode,
  onShare,
}: PlayerBarProps) {
  const reduceMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const [shareNote, setShareNote] = useState(false);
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

  const handleShare = async () => {
    const ok = await onShare();
    if (ok) {
      setShareNote(true);
      window.setTimeout(() => setShareNote(false), 2500);
    }
  };

  const repeatLabel =
    repeat === 'one' ? 'Ulangi satu mix' : repeat === 'all' ? 'Ulangi semua' : 'Ulangi mati';

  const transport = (
    <>
      <button
        type="button"
        onClick={onPrevious}
        className="transport-skip"
        aria-label="Track sebelumnya"
        title="Track sebelumnya (P)"
      >
        <SkipBack className="w-5 h-5" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => onSkip(-10)}
        className="transport-skip"
        aria-label="Mundur 10 detik"
        title="Mundur 10 detik"
      >
        <RotateCcw className="w-5 h-5" aria-hidden="true" />
        <span aria-hidden="true">10</span>
      </button>
      <motion.button
        type="button"
        onClick={onToggle}
        whileTap={reduceMotion ? undefined : { scale: 0.94 }}
        className="transport-primary hover:scale-105 transition-transform"
        aria-label={isBuffering ? 'Memuat audio' : isPlaying ? 'Jeda' : 'Putar'}
      >
        {isBuffering ? (
          <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
        ) : isPlaying ? (
          <Pause className="w-6 h-6 fill-current" aria-hidden="true" />
        ) : (
          <Play className="w-6 h-6 fill-current ml-0.5" aria-hidden="true" />
        )}
      </motion.button>
      <button
        type="button"
        onClick={() => onSkip(10)}
        className="transport-skip"
        aria-label="Maju 10 detik"
        title="Maju 10 detik"
      >
        <RotateCw className="w-5 h-5" aria-hidden="true" />
        <span aria-hidden="true">10</span>
      </button>
      <button
        type="button"
        onClick={onNext}
        className="transport-skip"
        aria-label="Track berikutnya"
        title="Track berikutnya (N)"
      >
        <SkipForward className="w-5 h-5" aria-hidden="true" />
      </button>
    </>
  );

  const seekBar = (
    <div className="w-full flex items-center gap-2 md:gap-3">
      <span
        className="text-[11px] md:text-xs font-mono text-zinc-300 w-9 md:w-10 text-right tabular-nums"
        aria-hidden="true"
      >
        {formatTime(currentTime)}
      </span>
      <div className="relative flex-1 h-5 flex items-center">
        <input
          type="range"
          aria-label="Posisi pemutaran"
          min={0}
          max={duration || 100}
          step={0.1}
          value={currentTime}
          onChange={(event) => onSeek(Number.parseFloat(event.target.value))}
          className="player-range w-full h-1 bg-white/10 rounded-full appearance-none cursor-pointer relative z-10"
        />
        <div
          aria-hidden="true"
          className="absolute left-0 h-1 bg-gradient-to-r from-neon-purple to-neon-cyan pointer-events-none rounded-full"
          style={{
            width: `${progress * 100}%`,
            boxShadow: isPlaying ? '0 0 10px rgba(0, 242, 255, 0.4)' : 'none',
          }}
        />
      </div>
      <span
        className="text-[11px] md:text-xs font-mono text-zinc-300 w-9 md:w-10 tabular-nums"
        aria-hidden="true"
      >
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
        aria-label={muted ? 'Suara aktifkan' : 'Bisukan suara'}
        className="transport-skip"
      >
        {muted || volume === 0 ? (
          <VolumeX className="w-5 h-5" aria-hidden="true" />
        ) : (
          <Volume2 className="w-5 h-5" aria-hidden="true" />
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

  const extraControls = (
    <>
      <button
        type="button"
        onClick={onToggleShuffle}
        aria-pressed={shuffle}
        aria-label="Acak urutan putar"
        title="Acak"
        className={`transport-skip ${shuffle ? 'ring-2 ring-neon-cyan' : ''}`}
      >
        <Shuffle className="w-4 h-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={onCycleRepeat}
        aria-label={`${repeatLabel} — ketuk untuk mengubah`}
        title={repeatLabel}
        className={`transport-skip ${repeat !== 'off' ? 'ring-2 ring-neon-cyan' : ''}`}
      >
        {repeat === 'one' ? (
          <Repeat1 className="w-4 h-4" aria-hidden="true" />
        ) : (
          <Repeat className="w-4 h-4" aria-hidden="true" />
        )}
      </button>
      <div className="flex items-center gap-1" role="group" aria-label="Mode visualizer">
        {MODES.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => onVisualizerMode(id)}
            aria-pressed={visualizerMode === id}
            aria-label={label}
            title={label}
            className={`transport-skip ${visualizerMode === id ? 'ring-2 ring-neon-cyan' : ''}`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2" role="group" aria-label="Tema aksen warna">
        {ACCENTS.map(({ id, label, color }) => (
          <button
            key={id}
            type="button"
            onClick={() => onAccent(id)}
            aria-pressed={accent === id}
            aria-label={label}
            title={label}
            className="w-6 h-6 rounded-full border-2 transition-transform hover:scale-110"
            style={{
              backgroundColor: color,
              borderColor: accent === id ? '#ffffff' : 'transparent',
            }}
          />
        ))}
      </div>
      <div className="relative">
        <button
          type="button"
          onClick={handleShare}
          aria-label="Bagikan tautan mix ini"
          title="Bagikan tautan"
          className="transport-skip"
        >
          <Share2 className="w-4 h-4" aria-hidden="true" />
        </button>
        {shareNote ? (
          <span
            role="status"
            className="absolute -top-8 right-0 whitespace-nowrap rounded bg-black/80 px-2 py-1 text-[11px] text-white"
          >
            Tautan tersalin
          </span>
        ) : null}
      </div>
    </>
  );

  return (
    <motion.div
      initial={reduceMotion ? false : { y: 100 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.3 }}
      className="y2k-player-deck fixed bottom-0 inset-x-0 z-50 px-3 py-3 md:px-8 md:py-4"
      role="region"
      aria-label="Pemutar audio"
    >
      <div className="max-w-7xl mx-auto flex flex-col gap-2 md:gap-3">
        <div className="flex items-center gap-3 md:gap-8">
          <div className="flex items-center gap-3 min-w-0 md:min-w-[220px] md:max-w-[260px]">
            <div
              className="y2k-record-tile w-10 h-10 md:w-12 md:h-12 rounded-lg relative overflow-hidden flex-shrink-0"
              aria-hidden="true"
            >
              <Disc
                className={`absolute inset-0 m-auto w-5 h-5 md:w-6 md:h-6 text-white ${isPlaying ? 'animate-spin-slow' : ''}`}
              />
            </div>
            <div className="min-w-0">
              <p className="y2k-player-title text-xs md:text-sm font-bold truncate">
                {currentSetlist.title}
              </p>
              <p className="y2k-player-tags text-[11px] uppercase tracking-widest truncate">
                {currentSetlist.tags.join(' / ')}
              </p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-3 mx-auto">{transport}</div>

          <div className="flex md:hidden items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => onSkip(-10)}
              className="transport-skip"
              aria-label="Mundur 10 detik"
            >
              <RotateCcw className="w-5 h-5" aria-hidden="true" />
              <span aria-hidden="true">10</span>
            </button>
            <motion.button
              type="button"
              onClick={onToggle}
              whileTap={reduceMotion ? undefined : { scale: 0.94 }}
              className="transport-primary"
              aria-label={isBuffering ? 'Memuat audio' : isPlaying ? 'Jeda' : 'Putar'}
            >
              {isBuffering ? (
                <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
              ) : isPlaying ? (
                <Pause className="w-6 h-6 fill-current" aria-hidden="true" />
              ) : (
                <Play className="w-6 h-6 fill-current ml-0.5" aria-hidden="true" />
              )}
            </motion.button>
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              aria-label={expanded ? 'Tutup kontrol penuh' : 'Buka kontrol penuh'}
              className="transport-skip"
            >
              {expanded ? (
                <ChevronDown className="w-5 h-5" aria-hidden="true" />
              ) : (
                <ChevronUp className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="hidden md:block ml-auto">{volumeControl}</div>
        </div>

        {seekBar}

        <div
          className={
            expanded ? 'flex flex-wrap items-center justify-center gap-3 md:hidden' : 'hidden'
          }
        >
          <div className="flex items-center gap-2">{transport}</div>
          {volumeControl}
        </div>
        <div
          className={
            expanded
              ? 'flex flex-wrap items-center justify-center gap-3'
              : 'hidden md:flex flex-wrap items-center justify-center gap-3'
          }
        >
          {extraControls}
        </div>
      </div>
    </motion.div>
  );
}
