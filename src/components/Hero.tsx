/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useRef, type MouseEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Pause, Play } from 'lucide-react';
import type { Setlist, VisualizerMode } from '../types';
import Visualizer from './Visualizer';

interface HeroProps {
  setlist: Setlist;
  isPlaying: boolean;
  isBuffering: boolean;
  hasError: boolean;
  durationLabel: string;
  analyser: AnalyserNode | null;
  visualizerMode: VisualizerMode;
  accentColor: string;
  onToggle: () => void;
  onRetry: () => void;
}

export default function Hero({
  setlist,
  isPlaying,
  isBuffering,
  hasError,
  durationLabel,
  analyser,
  visualizerMode,
  accentColor,
  onToggle,
  onRetry,
}: HeroProps) {
  const reduceMotion = useReducedMotion();
  const tiltRef = useRef<HTMLDivElement>(null);

  const handleTilt = (event: MouseEvent<HTMLDivElement>) => {
    const node = tiltRef.current;
    if (!node || reduceMotion) return;
    if (!window.matchMedia('(pointer: fine)').matches) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    node.style.transform = `perspective(900px) rotateX(${(-py * 8).toFixed(2)}deg) rotateY(${(px * 8).toFixed(2)}deg)`;
  };

  const resetTilt = () => {
    if (tiltRef.current) tiltRef.current.style.transform = '';
  };

  const pill = isBuffering ? 'Memuat…' : isPlaying ? 'Sedang diputar' : 'Siap diputar';
  const meta = [
    durationLabel,
    setlist.bpm ? `${setlist.bpm} BPM` : null,
    setlist.year ? `Tahun ${setlist.year}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section className="mt-8 md:mt-12 mb-16 md:mb-24 grid w-full min-w-0 grid-cols-1 md:grid-cols-2 gap-8 md:gap-12 items-center">
      <motion.div
        className="min-w-0"
        initial={reduceMotion ? false : { opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.8 }}
      >
        <span className="inline-block px-3 py-1 bg-neon-cyan/10 border border-neon-cyan/20 rounded text-[11px] font-mono text-neon-cyan uppercase tracking-widest mb-6">
          {pill}
        </span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.h1
            key={setlist.id}
            className="text-4xl md:text-7xl font-extrabold tracking-tighter leading-none mb-8 text-white uppercase break-words"
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -12 }}
            transition={{ duration: 0.3 }}
          >
            {setlist.title}
          </motion.h1>
        </AnimatePresence>
        <p className="text-zinc-300 text-base md:text-lg mb-4 md:mb-6 max-w-md leading-relaxed">
          Jelajahi soundscape imersif pilihan Ayyi — pilih mix lain dari daftar di bawah untuk
          mengganti yang sedang tampil di sini.
        </p>
        {meta ? (
          <p className="font-mono text-[12px] uppercase tracking-widest text-zinc-400 mb-8">
            {meta} — {setlist.tags.join(' / ')}
          </p>
        ) : null}

        {hasError ? (
          <div
            role="alert"
            className="mb-6 max-w-md rounded-xl border border-red-400/40 bg-red-500/10 p-4 text-sm text-red-100"
          >
            <p className="font-semibold mb-1">Mix ini sedang tidak tersedia</p>
            <p className="text-red-200/90 mb-3">
              Audio gagal dimuat atau diputar. Coba lagi, atau dengarkan Ayyi di platform lain.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onRetry}
                className="chrome-button px-4 py-1.5 rounded-full text-sm font-bold"
              >
                Coba lagi
              </button>
              <a
                href="https://soundcloud.com/daexhi"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4 text-[13px]"
              >
                SoundCloud
              </a>
              <a
                href="https://www.mixcloud.com/daexhi/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4 text-[13px]"
              >
                Mixcloud
              </a>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-4">
          <motion.button
            type="button"
            onClick={onToggle}
            whileTap={reduceMotion ? undefined : { scale: 0.94 }}
            aria-label={isPlaying ? `Jeda ${setlist.title}` : `Putar ${setlist.title}`}
            className="chrome-button group flex items-center gap-3 px-6 md:px-8 py-3 md:py-4 font-bold rounded-full transition-transform hover:scale-105"
          >
            {isPlaying ? (
              <>
                <Pause className="w-5 h-5 fill-current" aria-hidden="true" />
                JEDA MIX
              </>
            ) : (
              <>
                <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                PUTAR MIX
              </>
            )}
          </motion.button>
          <a
            href="#collection"
            className="text-sm font-medium text-zinc-300 hover:text-white transition-colors border-b border-zinc-700 pb-1"
          >
            Lihat semua mix
          </a>
        </div>
      </motion.div>

      <motion.div
        initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1, delay: 0.2 }}
        className="relative min-w-0 glass-morphism rounded-3xl p-6 md:p-8 overflow-hidden w-full h-[350px] md:h-auto md:aspect-[4/3] flex flex-col justify-end"
        onMouseMove={handleTilt}
        onMouseLeave={resetTilt}
      >
        <div
          ref={tiltRef}
          className="absolute inset-0 will-change-transform"
          style={{ transition: 'transform 200ms ease-out' }}
        >
          <div className="absolute inset-0 bg-gradient-to-t from-dark-surface via-transparent to-transparent opacity-80 z-10 pointer-events-none" />
          <Visualizer
            analyser={analyser}
            isActive={isPlaying}
            mode={visualizerMode}
            accent={accentColor}
          />
        </div>

        <div className="relative z-10 pointer-events-none">
          <div className="flex items-center gap-3 mb-2">
            <div className="flex gap-1 h-6 items-end" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className={`eq-bar ${isPlaying ? '' : 'eq-paused'}`}
                  style={{ animationDelay: `${i * 0.15}s` }}
                />
              ))}
            </div>
            <span className="text-[11px] font-mono text-neon-cyan uppercase tracking-widest">
              Live Audio Engine
            </span>
          </div>
          <h2 className="text-2xl font-bold text-white">{setlist.title}</h2>
          <p className="inline-block max-w-full mt-2 text-zinc-200 font-mono text-[11px] sm:text-sm uppercase tracking-wider bg-black/60 px-3 py-1 rounded break-words">
            {durationLabel} — {setlist.tags.join(' / ')}
          </p>
        </div>
      </motion.div>
    </section>
  );
}
