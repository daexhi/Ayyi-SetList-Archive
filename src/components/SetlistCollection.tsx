/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { AnimatePresence } from 'motion/react';
import { Play, Search } from 'lucide-react';
import type { Setlist } from '../types';
import SetlistRow from './SetlistRow';
import { collectGenres, normalizeGenre } from '../lib/playerUtils';
import type { OfflineDownloadState } from '../lib/offlineAudio';

export type SortMode = 'default' | 'title' | 'duration' | 'bpm';

interface SetlistCollectionProps {
  items: Setlist[];
  totalCount: number;
  tags: string[];
  search: string;
  selectedTag: string;
  sort: SortMode;
  actualDurations: Record<string, string>;
  playCounts: Record<string, number>;
  currentId: string;
  playingId: string | null;
  progress: number | null;
  errorTrackId: string | null;
  onSearch: (value: string) => void;
  onTag: (tag: string) => void;
  onSort: (sort: SortMode) => void;
  onPlay: (setlist: Setlist) => void;
  onVisible: (setlist: Setlist) => void;
  onPlayAll: () => void;
  onResetFilters: () => void;
  offlineStates: Record<string, OfflineDownloadState>;
  onToggleOfflineDownload: (setlist: Setlist) => void;
}

export default function SetlistCollection({
  items,
  totalCount,
  tags,
  search,
  selectedTag,
  sort,
  actualDurations,
  playCounts,
  currentId,
  playingId,
  progress,
  errorTrackId,
  onSearch,
  onTag,
  onSort,
  onPlay,
  onVisible,
  onPlayAll,
  onResetFilters,
  offlineStates,
  onToggleOfflineDownload,
}: SetlistCollectionProps) {
  const filtered = items.length !== totalCount;
  const genreOptions = collectGenres([tags]);
  const selectedGenre = selectedTag === 'all' ? 'all' : normalizeGenre(selectedTag);

  return (
    <section id="collection" aria-labelledby="collection-heading" className="mb-24 scroll-mt-8">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h2 id="collection-heading" className="text-3xl font-bold text-white mb-2">
            All Mixes
          </h2>
          <p className="text-zinc-400">
            {filtered
              ? `Showing ${items.length} of ${totalCount} mixes`
              : 'Performance archive and themed collections.'}
          </p>
        </div>
        {items.length > 0 ? (
          <button
            type="button"
            onClick={onPlayAll}
            className="chrome-button inline-flex items-center gap-2 px-5 py-2 rounded-full text-sm font-bold"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            Play all results
          </button>
        ) : null}
      </div>

      <div className="flex flex-col gap-4 mb-6">
        <div className="flex flex-col sm:flex-row gap-3">
          <label className="relative flex-1">
            <span className="sr-only">Search mixes by title or tag</span>
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => onSearch(event.target.value)}
              placeholder="Search titles or genres…"
              className="w-full rounded-full bg-white/5 border border-white/10 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-500"
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-zinc-300">
            Sort
            <select
              value={sort}
              onChange={(event) => onSort(event.target.value as SortMode)}
              aria-label="Sort the mix list"
              className="rounded-full bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white [&>option]:text-black"
            >
              <option value="default">Archive order</option>
              <option value="title">Title A–Z</option>
              <option value="duration">Duration</option>
              <option value="bpm">BPM</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by genre">
          <button
            type="button"
            onClick={() => onTag('all')}
            aria-pressed={selectedTag === 'all'}
            className={`px-4 py-1.5 rounded-full text-[12px] font-semibold border transition-colors ${
              selectedTag === 'all'
                ? 'bg-neon-cyan text-black border-neon-cyan'
                : 'bg-white/5 text-zinc-300 border-white/10 hover:text-white'
            }`}
          >
            All genres
          </button>
          {genreOptions.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onTag(tag)}
              aria-pressed={selectedGenre === tag}
              className={`px-4 py-1.5 rounded-full text-[12px] font-semibold border transition-colors ${
                selectedGenre === tag
                  ? 'bg-neon-cyan text-black border-neon-cyan'
                  : 'bg-white/5 text-zinc-300 border-white/10 hover:text-white'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="glass-morphism rounded-2xl p-8 text-center">
          <p className="text-zinc-300 mb-4">No mixes match this search or filter.</p>
          <button
            type="button"
            onClick={onResetFilters}
            className="chrome-button px-5 py-2 rounded-full text-sm font-bold"
          >
            Show all mixes
          </button>
        </div>
      ) : (
        <div className="y2k-panel-frame">
          <div className="y2k-setlist-panel overflow-hidden rounded-[16px]">
            <div
              aria-hidden="true"
              className="y2k-setlist-head hidden md:grid grid-cols-[auto_1fr_auto] gap-4 px-6 py-4 border-b border-white/5 text-[11px] font-mono uppercase tracking-widest"
            >
              <span>Status</span>
              <span>Title / Genre</span>
              <span>Duration</span>
            </div>
            <div className="y2k-setlist-rows p-1 md:p-3">
              <AnimatePresence initial={false}>
                {items.map((setlist) => (
                  <SetlistRow
                    key={setlist.id}
                    setlist={setlist}
                    displayDuration={actualDurations[setlist.id] ?? setlist.duration}
                    isCurrent={currentId === setlist.id}
                    isPlaying={playingId === setlist.id}
                    hasError={errorTrackId === setlist.id}
                    progress={currentId === setlist.id ? progress : null}
                    playCount={playCounts[setlist.id] ?? 0}
                    offlineState={offlineStates[setlist.id]}
                    onPlay={onPlay}
                    onVisible={onVisible}
                    onToggleOffline={onToggleOfflineDownload}
                  />
                ))}
              </AnimatePresence>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
