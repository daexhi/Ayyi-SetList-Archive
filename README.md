# Ayyi SetList Archive

A neon Y2K-style archive of DJ Ayyi's mixes, with an in-page audio player and live audio visualizer. Single-page React app (React 19 + Vite 6 + Tailwind CSS v4 + motion + lucide-react) — no backend required.

## Features

- Eight curated setlists: hard techno, rawstyle / hard techno, hipdut, IndoBounce, big room, and fest mixes.
- Player bar always visible: on desktop a single row (track info left, transport + prominent seek in the centre, volume + mute right); on mobile it stacks track info, the same transport row, then seek. Transport order — shuffle, previous, skip −10s, play/pause, skip +10s, next, repeat off/all/one — with larger, thicker-stroke icons, readable "10" labels, and active states shown with a ring, a dot, and `aria-pressed` (not colour alone). Volume + mute are included on mobile in an expandable panel.
- Hero always reflects the selected track (title, BPM, year, tags, duration) with a Play/Pause button for that track and a "View all mixes" scroll CTA. The whole UI (text and aria-labels, `lang="en"`) is in English.
- Collection panel with a rotating neon border (a cyan-to-violet conic trail travelling around the frame; disabled under reduced motion).
- Collection: search by title/tag, genre tag filter chips (canonical uppercase, de-duplicated case-insensitively — e.g. `Rawstyle` and `RAWSTYLE` collapse to one `RAWSTYLE` chip, while `BASSLINE` and `BASSLINE BOUNCE` stay distinct), sort by archive order / title / duration / BPM, result count, "Play all results", and an empty state with reset.
- Tap a row to play; the active row shows an equalizer icon, progress, and playing state. Next/prev and autoplay follow the currently visible (filtered) order.
- Footer: gradient divider line, chrome wordmark with a dynamic copyright year, and platform links (Roblox, Discord, SoundCloud, Mixcloud) with neon hover glow/underline and clear `:focus-visible` rings.
- Deep links per track via `#track=<id>` (loads ready to play, no forced autoplay).
- Resume prompt ("Resume from …?") via a toast; last track, position, and volume persist in localStorage.
- Lightweight per-mix play counts stored locally on this device.
- Keyboard shortcuts: Space (play/pause), ←/→ (seek ±10s), ↑/↓ (volume), N (next), P (previous). Ignored while typing in inputs.
- Media Session API integration for lock-screen / headphone controls.
- PWA: web app manifest + service worker (app-shell cache; audio range requests pass through to the network so seeking still works). On mobile widths each track row also shows an offline download button (hidden on desktop): tapping it streams that mix into a dedicated audio cache (`ayyi-audio-v1`, separate from the shell cache) inside the service worker with live progress %, a check state once downloaded, and an English error line if it fails (network, expired link, or storage quota — checked against `navigator.storage.estimate()` before and during the download). Downloaded tracks then play and seek fully offline in the installed PWA: the worker matches playback requests by a stable per-track key (our origin + `/offline-audio/` + the audio URL pathname, signature query ignored) and answers Range requests with proper `206` slicing. Nothing is cached automatically — only on tap — and tapping a downloaded track's button again removes its cached copy. Downloaded state is read back from Cache Storage on load, so it persists across reloads; shell deploys never wipe downloaded tracks.
- Open Graph / Twitter cards and JSON-LD `MusicPlaylist` metadata in `index.html`.
- Error boundary with a recoverable fallback; audio load/play failures show "This mix is unavailable" with retry and SoundCloud/Mixcloud links.
- Accessibility: semantic `<button>` rows with `aria-pressed`, one `<h1>`, labelled sliders, `aria-hidden` decorative canvas, `aria-live` track announcements, visible `:focus-visible` rings, WCAG-AA-oriented small-text contrast, and full `prefers-reduced-motion` coverage (entrance, spin/pulse, equalizer bars, shimmer, orbit, and the visualizer loop).
- Performance: visualizer bars decay smoothly to the baseline over ~1s when paused and only then does the RAF loop stop (instant settle under reduced motion), DPR capped at 2, cached gradients, capped bar counts, no `shadowBlur` (a beat-driven halo glow replaces it), lighter mobile blur/backdrop, beat-reactive neon glow on the bars (a weighted bass-bin envelope maps monotonically to halo/tip brightness — stronger kick, brighter glow; clamped so it never blows out; bars use fast-attack/slow-release smoothing and a log frequency mapping with a bar count derived from the live canvas width, so bars fill the panel edge-to-edge and dance to the kick; glow decays with the bars on pause and is off under reduced motion), 16-layer deep-extrusion orbit typography with a gentle sway (no edge-on tumble, so letters keep their natural proportions) paused when the tab is hidden, fonts via preconnect + `display=swap` with reduced weights, `preload="none"` on the main audio element, and durations probed lazily (IntersectionObserver) instead of preloading all files.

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
- `src/components/PlayerBar.tsx` — desktop row (track info, transport + seek centre, volume right) that stacks on mobile, with an expandable volume panel.
- `src/components/Visualizer.tsx` — canvas bars visualizer (fixed cyan accent, beat-reactive neon glow driven by the bass envelope).
- `src/components/ErrorBoundary.tsx` — app-level error boundary.
- `src/lib/playerUtils.ts` (+ `.test.ts`) — pure player helpers and their tests.
- `src/lib/offlineAudio.ts` (+ `.test.ts`) — offline-download helpers: stable per-track cache key, Range parsing, download progress; `src/hooks/useOfflineDownloads.ts` — per-track download state derived from Cache Storage, driven by service-worker progress messages.
- `src/types.ts` — shared types (`Setlist`, `PlayerState`).
- `src/index.css` — Y2K/chrome/neon styling (single `.neon-glow` and `.transport-skip` definitions).
- `public/manifest.webmanifest`, `public/sw.js` — PWA manifest and service worker.
- `vercel.json` — security headers (CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).
- `.github/workflows/ci.yml` — CI on push/PR: `npm ci`, lint, test, build.
- `.github/dependabot.yml` — weekly npm + GitHub Actions updates. (Dependabot _security alerts_ are a repository Settings toggle and cannot be enabled from code.)

## Audio hosting note

The mixes currently stream from Dropbox signed links (`dl.dropboxusercontent.com`). Those signed URLs can expire or be rotated by Dropbox, which would break playback until the links in `src/data/setlists.ts` are refreshed. The durable fix is to re-host the audio files on stable storage with an S3-compatible API (e.g. Cloudflare R2 or S3) behind a CDN domain with CORS + HTTP Range support, then point `audioUrl` at the new URLs — filenames stay the same. That migration needs storage credentials that are not in this repo, so it is intentionally left as a follow-up: update the URLs in `src/data/setlists.ts` once the files are hosted, and everything else (deep links, schema validation, visualizer CORS handling) already works with any stable HTTPS host that allows `crossOrigin="anonymous"` fetches. The analyser is created defensively so a CORS failure can never silence playback. Downloaded offline copies are the one exception to link expiry: they are keyed by URL pathname (signature ignored), so a track downloaded before its signed URL rotated keeps playing offline until the user removes it or the browser evicts it under storage pressure.

## License

Apache-2.0 — see [LICENSE](./LICENSE).
