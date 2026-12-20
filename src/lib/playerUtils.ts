/** Pure player helpers — covered by playerUtils.test.ts. */

export function formatTime(time: number): string {
  if (!Number.isFinite(time) || 0 > time) return '0:00';
  const hours = Math.floor(time / 3600);
  const minutes = Math.floor((time % 3600) / 60);
  const seconds = Math.floor(time % 60);
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

/** Clamp a seek target into [0, duration]; unknown duration means no upper bound. */
export function clampSeek(target: number, duration: number): number {
  const max = Number.isFinite(duration) && duration > 0 ? duration : Number.POSITIVE_INFINITY;
  return Math.max(0, Math.min(max, target));
}

export function nextIndex(current: number, length: number, repeat: 'off' | 'all' | 'one'): number {
  if (length === 0) return -1;
  if (repeat === 'one') return current;
  const next = current + 1;
  if (length > next) return next;
  return repeat === 'all' ? 0 : -1;
}

export function prevIndex(current: number, length: number): number {
  if (length === 0) return -1;
  return (current - 1 + length) % length;
}

/** Pick a random different index for shuffle. `random` injected for testing. */
export function shuffleIndex(
  current: number,
  length: number,
  random: () => number = Math.random,
): number {
  if (length === 0) return -1;
  if (length === 1) return 0;
  let pick = Math.floor(random() * length);
  if (pick === current) pick = (pick + 1) % length;
  return pick;
}

/** Parse a deep link hash like "#track=indobounce-mix". Returns null when absent. */
export function parseTrackHash(hash: string): string | null {
  const match = hash.match(/#track=([a-z0-9-]+)/);
  return match ? match[1] : null;
}

export function buildTrackHash(id: string): string {
  return `#track=${id}`;
}

export function smoothValue(previous: number, target: number, factor = 0.25): number {
  return previous + (target - previous) * factor;
}

/** Canonical genre label: trimmed, uppercase, "/" separator normalized to " / ". */
export function normalizeGenre(tag: string): string {
  return tag
    .split('/')
    .map((part) => part.trim().toUpperCase())
    .filter(Boolean)
    .join(' / ');
}

/** Normalize a tag list and de-duplicate case-insensitively, keeping first-seen order. */
export function normalizeGenres(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of tags) {
    const normalized = normalizeGenre(tag);
    const key = normalized.toLowerCase();
    if (normalized && !seen.has(key)) {
      seen.add(key);
      result.push(normalized);
    }
  }
  return result;
}

/** Collect canonical genre options across tag lists: normalized, deduped, sorted. */
export function collectGenres(tagLists: Iterable<readonly string[]>): string[] {
  const byKey = new Map<string, string>();
  for (const tags of tagLists) {
    for (const normalized of normalizeGenres(tags)) {
      byKey.set(normalized.toLowerCase(), normalized);
    }
  }
  return [...byKey.values()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}
