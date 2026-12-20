# Ayyi SetList Archive

A neon Y2K-style archive of DJ Ayyi's mixes, with an in-page audio player and live audio visualizer. Single-page React app (React 19 + Vite 6 + Tailwind CSS v4 + motion + lucide-react) — no backend required.

## Features

- Eight curated setlists: hard techno, rawstyle / hard techno, hipdut, IndoBounce, big room, and fest mixes.
- Player bar always visible: play/pause, previous/next, skip ±10s, seek, volume + mute (including mobile), shuffle, and repeat off/all/one.
- Hero always reflects the selected track (title, BPM, year, tags, duration) with a Play/Pause button for that track and a "Lihat semua mix" scroll CTA.
- Collection: search by title/tag, genre tag filter chips, sort by archive order / title / duration / BPM, result count, "Putar semua hasil", and an empty state with reset.
- Tap a row to play; the active row shows an equalizer icon, progress, and playing state. Next/prev and autoplay follow the currently visible (filtered) order.
- Detail panel per mix: notes, facts (duration / BPM / year / plays on this device), and tracklist chapters when available.
- Deep links per track via `#track=<id>` (loads ready to play, no forced autoplay) plus a share button (Web Share API with clipboard fallback).
- Resume prompt ("Lanjutkan dari menit terakhir?") via a toast; last track, position, and volume persist in localStorage.
- Lightweight per-mix play counts stored locally on this device.
- Keyboard shortcuts: Space (play/pause), ←/→ (seek ±10s), ↑/↓ (volume), N (next), P (previous). Ignored while typing in inputs.
- Media Session API integration for lock-screen / headphone controls.
- Accent theme picker (cyan / violet / pink) and visualizer mode picker (bars / waveform / radial), both persisted.
- PWA: web app manifest + service worker (app-shell cache; audio range requests pass through to the network so seeking still works).
- Open Graph / Twitter cards and JSON-LD `MusicPlaylist` metadata in `index.html`.
- Error boundary with a recoverable fallback; audio load/play failures show "Mix ini sedang tidak tersedia" with retry and SoundCloud/Mixcloud links.
- Accessibility: semantic `<button>` rows with `aria-pressed`, one `<h1>`, labelled sliders, `aria-hidden` decorative canvas, `aria-live` track announcements, visible `:focus-visible` rings, WCAG-AA-oriented small-text contrast, and full `prefers-reduced-motion` coverage (entrance, spin/pulse, equalizer bars, shimmer, orbit, and the visualizer loop).
- Performance: visualizer RAF stops when paused, DPR capped at 2, cached gradients, capped bar counts, shadow blur disabled on small screens, lighter mobile blur/backdrop, 7-layer orbit typography paused when the tab is hidden, fonts via preconnect + `display=swap` with reduced weights, `preload="none"` on the main audio element, and durations probed lazily (IntersectionObserver) instead of preloading all files.

## Run locally

Requirements: Node.js 20+ and npm.

```sh
npm install
npm run dev
```

Vite prints the local development URL in the terminal. Production build and preview:

```sh
npm run build
npm run preview
```

## Scripts

- `npm run dev` — dev server on port 3000.
- `npm run build` — production build to `dist/`.
- `npm run preview` — preview the production build.
- `npm run lint` — TypeScript (`tsc --noEmit`) + ESLint + Prettier check.
- `npm test` — Vitest unit tests for player utilities (time formatting, next/prev/shuffle, seek clamping, deep-link hash parsing, smoothing, and the setlist schema).
- `npm run clean` — remove `dist/`.

Format code with `npx prettier --write .` before committing; `npm run lint` enforces it in CI.

## Project structure

- `src/data/setlists.ts` — the 8 setlists, validated at import time with a Zod schema (slug id, https audio URL, BPM range, year range).
- `src/hooks/useAudioPlayer.ts` — playback state (play/pause/next/prev/seek/shuffle/repeat, lazy durations, persistence, Media Session, analyser setup).
- `src/components/Hero.tsx` — hero for the selected track.
- `src/components/SetlistCollection.tsx` — search, filters, sort, and the row list.
- `src/components/SetlistRow.tsx` — individual setlist row (`<button>`).
- `src/components/DetailPanel.tsx` — per-mix detail panel.
- `src/components/PlayerBar.tsx` — transport, seek/volume, shuffle/repeat, visualizer mode, accent, and share controls (compact mobile layout with an expandable panel).
- `src/components/Visualizer.tsx` — canvas visualizer (bars / waveform / radial).
- `src/components/ErrorBoundary.tsx` — app-level error boundary.
- `src/lib/playerUtils.ts` (+ `.test.ts`) — pure player helpers and their tests.
- `src/types.ts` — shared types (`Setlist`, `PlayerState`, `VisualizerMode`, `AccentTheme`).
- `src/index.css` — Y2K/chrome/neon styling (single `.neon-glow` and `.transport-skip` definitions).
- `public/manifest.webmanifest`, `public/sw.js` — PWA manifest and service worker.
- `vercel.json` — security headers (CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).
- `.github/workflows/ci.yml` — CI on push/PR: `npm ci`, lint, test, build.
- `.github/dependabot.yml` — weekly npm + GitHub Actions updates. (Dependabot _security alerts_ are a repository Settings toggle and cannot be enabled from code.)

## Audio hosting note

The mixes currently stream from Dropbox signed links (`dl.dropboxusercontent.com`). Those signed URLs can expire or be rotated by Dropbox, which would break playback until the links in `src/data/setlists.ts` are refreshed. The durable fix is to re-host the audio files on stable storage with an S3-compatible API (e.g. Cloudflare R2 or S3) behind a CDN domain with CORS + HTTP Range support, then point `audioUrl` at the new URLs — filenames stay the same. That migration needs storage credentials that are not in this repo, so it is intentionally left as a follow-up: update the URLs in `src/data/setlists.ts` once the files are hosted, and everything else (deep links, schema validation, visualizer CORS handling) already works with any stable HTTPS host that allows `crossOrigin="anonymous"` fetches. The analyser is created defensively so a CORS failure can never silence playback.

## License

Apache-2.0 — see [LICENSE](./LICENSE).
