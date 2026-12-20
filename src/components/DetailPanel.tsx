/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { Pause, Play } from 'lucide-react';
import type { Setlist } from '../types';
import { formatTime } from '../lib/playerUtils';

interface DetailPanelProps {
  setlist: Setlist;
  durationLabel: string;
  playCount: number;
  isPlaying: boolean;
  onToggle: () => void;
}

export default function DetailPanel({
  setlist,
  durationLabel,
  playCount,
  isPlaying,
  onToggle,
}: DetailPanelProps) {
  const facts = [
    { label: 'Durasi', value: durationLabel },
    { label: 'BPM', value: setlist.bpm ? String(setlist.bpm) : 'Belum diketahui' },
    { label: 'Tahun rekaman', value: setlist.year ? String(setlist.year) : 'Belum diketahui' },
    { label: 'Diputar di perangkat ini', value: playCount > 0 ? `${playCount}x` : 'Belum pernah' },
  ];

  return (
    <section aria-labelledby="detail-heading" className="mb-24">
      <h2 id="detail-heading" className="sr-only">
        Detail mix terpilih
      </h2>
      <div className="glass-morphism rounded-3xl p-6 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div className="min-w-0">
            <p className="font-mono text-[11px] uppercase tracking-widest text-neon-cyan mb-2">
              Mix terpilih
            </p>
            <h3 className="text-2xl md:text-3xl font-bold text-white break-words">
              {setlist.title}
            </h3>
            <p className="mt-2 flex flex-wrap gap-2">
              {setlist.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-block px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] font-mono uppercase tracking-widest text-zinc-200"
                >
                  {tag}
                </span>
              ))}
            </p>
          </div>
          <button
            type="button"
            onClick={onToggle}
            aria-label={isPlaying ? `Jeda ${setlist.title}` : `Putar ${setlist.title}`}
            className="chrome-button inline-flex items-center gap-2 px-5 py-2.5 rounded-full font-bold text-sm"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            )}
            {isPlaying ? 'Jeda' : 'Putar'}
          </button>
        </div>

        <p className="text-zinc-300 leading-relaxed mb-6 max-w-3xl">
          {setlist.notes ??
            'Mix utuh dalam satu file audio. Catatan per segmen akan tampil di sini bila ditambahkan ke data arsip.'}
        </p>

        <dl className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          {facts.map((fact) => (
            <div
              key={fact.label}
              className="rounded-xl bg-black/30 border border-white/5 px-4 py-3"
            >
              <dt className="text-[11px] font-mono uppercase tracking-widest text-zinc-400 mb-1">
                {fact.label}
              </dt>
              <dd className="text-sm font-semibold text-white">{fact.value}</dd>
            </div>
          ))}
        </dl>

        {setlist.tracklist && setlist.tracklist.length > 0 ? (
          <div>
            <h4 className="text-sm font-bold text-white mb-3">Tracklist</h4>
            <ol className="space-y-2">
              {setlist.tracklist.map((chapter) => (
                <li
                  key={`${chapter.startsAt}-${chapter.title}`}
                  className="flex items-center justify-between gap-4 rounded-lg bg-white/5 px-4 py-2.5 text-sm"
                >
                  <span className="text-zinc-100">{chapter.title}</span>
                  <span className="font-mono text-zinc-400">{formatTime(chapter.startsAt)}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <p className="text-sm text-zinc-400">
            Belum ada tracklist per segmen untuk mix ini — durasi penuh {durationLabel}.
          </p>
        )}

        <p className="mt-6 text-sm text-zinc-400">
          Dengarkan juga di{' '}
          <a
            href="https://soundcloud.com/daexhi"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4 text-zinc-200"
          >
            SoundCloud
          </a>{' '}
          atau{' '}
          <a
            href="https://www.mixcloud.com/daexhi/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4 text-zinc-200"
          >
            Mixcloud
          </a>
          .
        </p>
      </div>
    </section>
  );
}
