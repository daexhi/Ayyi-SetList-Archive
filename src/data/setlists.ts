/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { z } from 'zod';
import type { Setlist } from '../types';
import { normalizeGenre, normalizeGenres } from '../lib/playerUtils';

export const setlistSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'id must be a lowercase slug'),
  title: z.string().min(1),
  duration: z
    .string()
    .regex(/^\d+:\d{2}$/)
    .optional(),
  audioUrl: z.string().url(),
  tags: z
    .array(
      z
        .string()
        .transform((tag) => normalizeGenre(tag))
        .pipe(z.string().min(1)),
    )
    .min(1)
    .transform((tags) => normalizeGenres(tags)),
  bpm: z.number().int().min(40).max(400).optional(),
  year: z.number().int().min(2000).max(2100).optional(),
  notes: z.string().optional(),
  tracklist: z
    .array(
      z.object({
        title: z.string().min(1),
        startsAt: z.number().nonnegative(),
      }),
    )
    .optional(),
});

/**
 * Audio files are currently hosted on Dropbox shared links (dl.dropboxusercontent.com).
 * Risk: signed shared-link tokens can expire or be revoked, which would break playback.
 * Mitigation path: re-host the masters on object storage (R2/S3/CDN) with stable URLs
 * and only replace `audioUrl` values here. See README "Audio hosting".
 * Offline downloads (mobile PWA) cache a copy under a stable key derived from the
 * URL pathname (see src/lib/offlineAudio.ts), so downloaded tracks keep playing
 * after a signature rotation until removed or evicted.
 */
export const SETLISTS: Setlist[] = [
  {
    id: 'bassline-bounce-mixtape',
    title: 'BASSLINE BOUNCE MIXTAPE',
    audioUrl:
      'https://dl.dropboxusercontent.com/scl/fi/j4le6y1q77vcpg8dwgsux/BASSLINE-BOUNCE-MIXTAPE.MP3?rlkey=09dhj73l84jel3ak144m66qn1&st=cmkgqlyy',
    tags: ['BASSLINE BOUNCE', 'BOLHA'],
  },
  {
    id: 'hard-techno-industrial-techno',
    title: 'HARD TECHNO MIX',
    audioUrl:
      'https://dl.dropboxusercontent.com/scl/fi/g4wckt55ad0fbr0xdecri/AYYI-HARD-TECHNO-SET.MP3?rlkey=3p0dn0timakn4mru6fzghlgi0&st=3bcd9lnf',
    tags: ['HARD TECHNO', 'INDUSTRIAL TECHNO'],
  },
  {
    id: 'rawstyle-hard-techno',
    title: 'RAWSTYLE / HARD TECHNO MIX LIVESET',
    audioUrl:
      'https://dl.dropboxusercontent.com/scl/fi/3zn9ub42qc30y7twcc5ku/RAWSTYLE-HARD-TECHNO-MIX-LIVESET.mp3?rlkey=xbc4en7is14ygaecrugqfm358&st=mmt731m6',
    tags: ['RAWSTYLE', 'HARD TECHNO'],
  },
  {
    id: 'hipdut-mixtape',
    title: 'HIPDUT MIXTAPE LIVESET',
    audioUrl:
      'https://dl.dropboxusercontent.com/scl/fi/ut8f82yorp89zh6w5947c/HIPDUT-MIXTAPE-LIVESET.mp3?rlkey=fqczlrxf1z5o84a7dj58f0bvh&st=rpe5fkss',
    tags: ['HIPDUT', 'BASSLINE BOUNCE'],
  },
  {
    id: 'indobounce-mix-2',
    title: 'IndoBounce Mix Set 2',
    audioUrl:
      'https://dl.dropboxusercontent.com/scl/fi/jzejtd2ftc292fa1rkynh/IndoBounce-Mix-Set-2.MP3?rlkey=62vtqwy6pv95i8wdfwot18b40&st=8zydo034',
    tags: ['INDOBOUNCE', 'BASSLINE'],
  },
  {
    id: 'featured',
    title: 'Hardcore & Rawstyle Mix #01',
    duration: '24:15',
    audioUrl:
      'https://dl.dropboxusercontent.com/scl/fi/gi9qf0xxstknhqp0qcg6g/hardcore_rawstyle_mix.MP3?rlkey=osd62cqf4gmuv6vcka8pbf754&st=rulxqy4d',
    tags: ['HARDCORE', 'RAWSTYLE'],
    bpm: 160,
  },
  {
    id: 'fest-mix-2024',
    title: 'Fest Mix: Closing Party of 2024',
    duration: '39:48',
    audioUrl:
      'https://dl.dropboxusercontent.com/scl/fi/wu8kn07wqf83diornavma/Fest-Mix-_-Closing-Party-of-2024-_-Big-Room-x-Techno-x-Oldskool-Ayyi-SoundLoadMate.com.mp3?rlkey=cpusm4q0zuak5b93txdumosud&st=e2d9t1i9',
    tags: ['BIG ROOM', 'TECHNO', 'OLDSKOOL'],
    bpm: 128,
    year: 2024,
  },
  {
    id: 'indobounce-mix',
    title: 'IndoBounce x Big Room Party Mix',
    duration: '28:12',
    audioUrl:
      'https://dl.dropboxusercontent.com/scl/fi/cxt495g9lko4oponme73m/IndoBounce-x-Big-Room-Party-Mix-Ayyi.mp3?rlkey=ggd4x5oeknwph9oa6yzaphxjk&st=wvl9ilis',
    tags: ['INDOBOUNCE', 'BIG ROOM', 'HARD DANCE'],
    bpm: 130,
  },
];

/** Validate every entry at import time so a bad URL/field fails the build loudly. */
export const validatedSetlists: Setlist[] = SETLISTS.map((item) => setlistSchema.parse(item));

export function getSetlistById(id: string): Setlist | undefined {
  return validatedSetlists.find((item) => item.id === id);
}
