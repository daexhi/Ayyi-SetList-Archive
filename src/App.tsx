/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Music2, X } from 'lucide-react';
import Hero from './components/Hero';
import SetlistCollection, { type SortMode } from './components/SetlistCollection';
import PlayerBar from './components/PlayerBar';
import Visualizer from './components/Visualizer';
import { validatedSetlists, getSetlistById } from './data/setlists';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import type { Setlist } from './types';
import {
  buildTrackHash,
  collectGenres,
  formatTime,
  normalizeGenre,
  parseTrackHash,
  smoothValue,
} from './lib/playerUtils';

function parseDurationLabel(label: string | undefined): number {
  if (!label) return Number.POSITIVE_INFINITY;
  const parts = label.split(':').map((part) => Number.parseInt(part, 10));
  if (parts.some((part) => Number.isNaN(part))) return Number.POSITIVE_INFINITY;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

export default function App() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const orbitRef = useRef<HTMLSpanElement>(null);

  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState('all');
  const [sort, setSort] = useState<SortMode>('default');
  const allTags = useMemo(() => collectGenres(validatedSetlists.map((item) => item.tags)), []);

  const visibleSetlists = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = validatedSetlists.filter((item) => {
      const wantedGenre = selectedTag === 'all' ? 'all' : normalizeGenre(selectedTag);
      const matchesTag =
        selectedTag === 'all' || item.tags.some((tag) => normalizeGenre(tag) === wantedGenre);
      const matchesSearch =
        query === '' ||
        item.title.toLowerCase().includes(query) ||
        item.tags.some((tag) => tag.toLowerCase().includes(query));
      return matchesTag && matchesSearch;
    });
    const sorted = [...filtered];
    if (sort === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title));
    if (sort === 'duration') {
      sorted.sort((a, b) => parseDurationLabel(a.duration) - parseDurationLabel(b.duration));
    }
    if (sort === 'bpm') {
      sorted.sort((a, b) => (a.bpm ?? 999) - (b.bpm ?? 999));
    }
    return sorted;
  }, [search, selectedTag, sort]);

  const orderIds = useMemo(() => visibleSetlists.map((item) => item.id), [visibleSetlists]);

  const {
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
  } = useAudioPlayer(audioRef, orderIds);

  const currentSetlist = player.currentSetlist;
  const currentDurationLabel =
    player.duration > 0
      ? formatTime(player.duration)
      : (actualDurations[currentSetlist.id] ?? currentSetlist.duration ?? '--:--');
  const currentProgress =
    player.duration > 0 ? Math.min(1, player.currentTime / player.duration) : null;

  const currentPlayingId = player.isPlaying ? currentSetlist.id : null;

  // Keep the URL hash in sync (deep link per track) without firing hashchange.
  const currentIdRef = useRef(currentSetlist.id);
  currentIdRef.current = currentSetlist.id;
  useEffect(() => {
    const hash = buildTrackHash(currentSetlist.id);
    if (window.location.hash !== hash) {
      window.history.replaceState(null, '', hash);
    }
  }, [currentSetlist.id]);

  // Opened via a shared deep link: select that track, ready to play (no forced autoplay).
  useEffect(() => {
    const onHashChange = () => {
      const id = parseTrackHash(window.location.hash);
      if (id && id !== currentIdRef.current && getSetlistById(id)) {
        selectTrack(id, false);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [selectTrack]);

  // Keyboard shortcuts: Space, arrows, N/P.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (event.code === 'Space') {
        event.preventDefault();
        void togglePlay();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        skipBy(-10);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        skipBy(10);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setVolume(Math.min(1, player.volume + 0.1));
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setVolume(Math.max(0, player.volume - 0.1));
      } else if (event.key === 'n' || event.key === 'N') {
        playNext();
      } else if (event.key === 'p' || event.key === 'P') {
        playPrevious();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, skipBy, setVolume, player.volume, playNext, playPrevious]);

  // 3D chrome orbit word: 16-layer extrusion with a gentle sway — it never tumbles
  // edge-on, so the letters keep their natural proportions; pauses while the tab is hidden.
  useEffect(() => {
    const word = orbitRef.current;
    if (!word) return;
    const transformAt = (
      x: number,
      y: number,
      z: number,
      rotateX: number,
      rotateY: number,
      scale: number,
    ) =>
      `translate3d(calc(-50% + ${x}vw), calc(-50% + ${y}vh), ${z}px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale(${scale})`;
    word.style.transform = transformAt(0, 0, 0, -3, -16, 1);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const drift = window.innerWidth < 640 ? 5 : 2.5;
    const frames: Keyframe[] = [
      { transform: transformAt(0, 0, 0, -3, -16, 1), offset: 0 },
      { transform: transformAt(-drift, 1.5, 30, 2, -6, 1.01), offset: 0.25 },
      { transform: transformAt(drift * 0.4, -2, 10, 4, 8, 0.99), offset: 0.5 },
      { transform: transformAt(drift, 1, 40, -2, 17, 1.02), offset: 0.75 },
      { transform: transformAt(0, 0, 0, -3, -16, 1), offset: 1 },
    ];
    const animation = word.animate(frames, {
      duration: 28000,
      iterations: Infinity,
      easing: 'ease-in-out',
    });
    const onVisibility = () => {
      if (document.hidden) animation.pause();
      else animation.play();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      animation.cancel();
    };
  }, []);

  // Beat-reactive glow intensity, smoothed toward the bass level.
  useEffect(() => {
    const element = mainRef.current;
    if (!element) return;
    if (!player.isPlaying || !analyser) {
      element.style.setProperty('--beat-intensity', '0');
      return;
    }
    const bassBins = 4;
    const dataArray = new Uint8Array(bassBins);
    let intensity = 0;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      analyser.getByteFrequencyData(dataArray);
      let sum = 0;
      for (let i = 0; i < bassBins; i += 1) sum += dataArray[i] ?? 0;
      const target = sum / bassBins / 255;
      const next = smoothValue(intensity, target);
      if (Math.abs(next - intensity) > 0.005 || next > 0.01) {
        intensity = next;
        element.style.setProperty('--beat-intensity', intensity.toFixed(3));
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [player.isPlaying, analyser]);

  const handlePlayAll = () => {
    const first = visibleSetlists[0];
    if (first) void playTrack(first);
  };

  return (
    <div
      ref={mainRef}
      className="min-h-screen bg-dark-surface font-sans selection:bg-neon-cyan/30 overflow-x-hidden"
    >
      <div className="sr-only" role="status" aria-live="polite">
        {player.isPlaying
          ? `Now playing ${currentSetlist.title}`
          : `Selected mix: ${currentSetlist.title}`}
      </div>

      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <Visualizer analyser={analyser} isActive={player.isPlaying} isBlurred />
      </div>

      <div className="y2k-orbit-stage" aria-hidden="true">
        <span ref={orbitRef} className="y2k-orbit-word">
          {Array.from({ length: 16 }, (_, index) => {
            const isFace = index === 15;
            return (
              <span
                key={index}
                className={isFace ? 'y2k-orbit-face' : 'y2k-orbit-depth'}
                style={{
                  transform: `translateZ(${isFace ? 0 : (index - 15) * 4}px)`,
                  opacity: isFace ? undefined : 0.5 + (index / 15) * 0.45,
                }}
              >
                AYYI
              </span>
            );
          })}
        </span>
      </div>

      <nav
        className="relative z-20 px-4 md:px-8 py-6 flex justify-between items-center max-w-7xl mx-auto"
        aria-label="Main navigation"
      >
        <div className="flex items-center gap-2">
          <img src="/favicon.svg" alt="" className="w-12 h-12 shrink-0" aria-hidden="true" />
          <div>
            <span className="chrome-sheen text-xl font-bold tracking-tight">AYYI</span>
            <span className="block text-[11px] font-mono text-neon-cyan uppercase tracking-widest">
              Just For Fun
            </span>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <a
            href="https://discordapp.com/users/1385949667359068268"
            target="_blank"
            rel="noopener noreferrer"
            className="chrome-button hidden sm:inline-flex px-5 py-2 rounded-full transition-all text-sm font-semibold"
          >
            Contact
          </a>
        </div>
      </nav>

      <main className="relative z-10 w-full min-w-0 max-w-7xl mx-auto px-4 md:px-8 pb-44">
        <Hero
          setlist={currentSetlist}
          isPlaying={player.isPlaying}
          isBuffering={player.isBuffering}
          hasError={player.error?.trackId === currentSetlist.id}
          durationLabel={currentDurationLabel}
          analyser={analyser}
          onToggle={() => void togglePlay()}
          onRetry={() => void retryCurrent()}
        />

        <SetlistCollection
          items={visibleSetlists}
          totalCount={validatedSetlists.length}
          tags={allTags}
          search={search}
          selectedTag={selectedTag}
          sort={sort}
          actualDurations={actualDurations}
          playCounts={playCounts}
          currentId={currentSetlist.id}
          playingId={currentPlayingId}
          progress={currentProgress}
          errorTrackId={player.error?.trackId ?? null}
          onSearch={setSearch}
          onTag={setSelectedTag}
          onSort={setSort}
          onPlay={(setlist: Setlist) => void togglePlay(setlist)}
          onVisible={loadDuration}
          onPlayAll={handlePlayAll}
          onResetFilters={() => {
            setSearch('');
            setSelectedTag('all');
            setSort('default');
          }}
        />

        <footer className="y2k-footer">
          <div className="y2k-footer-inner">
            <div className="y2k-footer-brand">
              <span className="y2k-footer-tile" aria-hidden="true">
                <Music2 className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
              </span>
              <span>
                <span className="chrome-sheen y2k-footer-wordmark">AYYI SETLIST ARCHIVE</span>
                <span className="y2k-footer-copy">
                  © {new Date().getFullYear()} AYYI SETLIST ARCHIVE
                </span>
              </span>
            </div>
            <nav aria-label="Ayyi on other platforms" className="y2k-footer-links">
              <a
                href="https://www.roblox.com/users/2600442975/profile"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Ayyi on Roblox"
                className="y2k-footer-link"
              >
                Roblox
              </a>
              <a
                href="https://discordapp.com/users/1385949667359068268"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Ayyi on Discord"
                className="y2k-footer-link"
              >
                Discord
              </a>
              <a
                href="https://soundcloud.com/daexhi"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Ayyi on SoundCloud"
                className="y2k-footer-link"
              >
                SoundCloud
              </a>
              <a
                href="https://www.mixcloud.com/daexhi/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Ayyi on Mixcloud"
                className="y2k-footer-link"
              >
                Mixcloud
              </a>
            </nav>
          </div>
        </footer>
      </main>

      <PlayerBar
        player={player}
        onToggle={() => void togglePlay()}
        onNext={playNext}
        onPrevious={playPrevious}
        onSeek={seekTo}
        onSkip={skipBy}
        onVolume={setVolume}
        onToggleMute={toggleMute}
        onToggleShuffle={toggleShuffle}
        onCycleRepeat={cycleRepeat}
      />

      {resumePrompt ? (
        <div
          role="status"
          className="fixed left-1/2 -translate-x-1/2 bottom-40 md:bottom-36 z-[60] glass-morphism rounded-full pl-5 pr-2 py-2 flex items-center gap-3 shadow-2xl max-w-[92vw]"
        >
          <span className="text-[13px] text-zinc-100 truncate">
            Resume from {formatTime(resumePrompt.position)}?
          </span>
          <button
            type="button"
            onClick={confirmResume}
            className="chrome-button px-4 py-1.5 rounded-full text-[13px] font-bold shrink-0"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={dismissResume}
            aria-label="Dismiss resume offer"
            className="shrink-0 rounded-full p-1.5 text-zinc-300 hover:text-white"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <audio ref={audioRef} crossOrigin="anonymous" preload="none" />
    </div>
  );
}
