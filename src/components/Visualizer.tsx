/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useRef } from 'react';
import { smoothValue } from '../lib/playerUtils';

interface VisualizerProps {
  analyser: AnalyserNode | null;
  isActive: boolean;
  isBlurred?: boolean;
}

const MAX_DPR = 2;
const ACCENT = '#00f2ff';
const MAX_BARS = 96;

function barCountForWidth(width: number, isBlurred: boolean): number {
  const pitch = isBlurred ? 16 : 9;
  const min = isBlurred ? 28 : 32;
  const max = isBlurred ? 96 : 84;
  if (!width) return isBlurred ? 32 : 48;
  return Math.max(min, Math.min(max, Math.floor(width / pitch)));
}

export default function Visualizer({ analyser, isActive, isBlurred = false }: VisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  // Per-instance bar state kept in a ref so a pause->play transition keeps
  // the current bar positions: decay-out starts from them, and a replay
  // attacks from the settled baseline instead of jumping.
  const stateRef = useRef({ smoothed: new Float32Array(MAX_BARS), envelope: 0 });

  // On unmount only, clear the published beat value (effect reruns for
  // pause/play hand the publication over to the next loop instance).
  useEffect(() => {
    if (isBlurred) return;
    return () => {
      document.documentElement.style.setProperty('--beat-intensity', '0');
    };
  }, [isBlurred]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let gradient: CanvasGradient | null = null;
    let tipSprite: HTMLCanvasElement | null = null;
    let bloomSprite: HTMLCanvasElement | null = null;
    let width = 0;
    let height = 0;
    let barCount = barCountForWidth(container.getBoundingClientRect().width, isBlurred);
    const heights = new Float32Array(MAX_BARS);

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      // Dynamic bar count from the live canvas width: bars always span the
      // full inner width edge-to-edge at any viewport size.
      barCount = barCountForWidth(rect.width, isBlurred);
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      // Assigning canvas.width/height clears the canvas, so reuse the
      // current backing store when the size is unchanged (pause/play
      // effect reruns call resize() again) instead of flashing blank.
      if (
        canvas.width === targetW &&
        canvas.height === targetH &&
        width === rect.width &&
        height === rect.height
      ) {
        return;
      }
      width = rect.width;
      height = rect.height;
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const grad = ctx.createLinearGradient(0, height, 0, 0);
      gradient = grad;
      if (isBlurred) {
        grad.addColorStop(0, 'rgba(188, 19, 254, 0.30)');
        grad.addColorStop(1, 'rgba(0, 242, 255, 0.30)');
      } else {
        grad.addColorStop(0, '#bc13fe');
        grad.addColorStop(1, ACCENT);
      }
    };

    const drawIdle = () => {
      ctx.clearRect(0, 0, width, height);
      if (!gradient) return;
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = gradient;
      const barWidth = width / barCount;
      for (let i = 0; i < barCount; i += 1) {
        ctx.fillRect(i * barWidth, height - 2, Math.max(1, barWidth - 1), 2);
      }
    };

    // Publish the bass envelope as --beat-intensity on :root so the hero
    // title glow pulses from the exact same envelope as these bars (single
    // source of truth, in sync on every hit). Stepped to 0.01 so identical
    // frames skip the DOM write; the blurred instance never publishes.
    let lastBeat = -1;
    const publishBeat = (value: number) => {
      if (isBlurred) return;
      const stepped = Math.round(value * 100) / 100;
      if (stepped !== lastBeat) {
        lastBeat = stepped;
        document.documentElement.style.setProperty('--beat-intensity', stepped.toFixed(2));
      }
    };

    resize();
    const resizeObserver = new ResizeObserver(() => {
      resize();
      if (reducedMotion || !analyser) drawIdle();
    });
    resizeObserver.observe(container);

    // Reduced motion, or no analyser (CORS fallback): one static idle frame,
    // no RAF loop and no fake beat.
    if (reducedMotion || !analyser) {
      publishBeat(0);
      drawIdle();
      return () => resizeObserver.disconnect();
    }

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    // Low bins (up to ~600 Hz) drive the beat envelope (kick/bass energy),
    // weighted toward the lowest bins where the kick lives.
    const binHz = analyser.context.sampleRate / Math.max(1, analyser.fftSize);
    const bassBinCount = Math.max(3, Math.min(8, Math.round(600 / Math.max(binHz, 1))));
    // Perceptual (log-like) mapping ceiling: energy above ~17 kHz is sparse;
    // stopping there keeps the right-hand bars alive instead of empty.
    const mapCeiling = Math.max(16, Math.floor(dataArray.length * 0.72));
    // Time-based asymmetric approach: fast attack, quicker release while
    // playing so valleys and glow troughs can fall between beats.
    const blend = (prev: number, target: number, ratePerSec: number, dt: number) =>
      smoothValue(prev, target, 1 - Math.exp(-ratePerSec * dt));

    let raf = 0;
    let lastTs = 0;

    const draw = (ts: number) => {
      const dt = lastTs === 0 ? 1 / 60 : Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      ctx.clearRect(0, 0, width, height);
      if (!gradient) return;
      // No shadowBlur at any size: the cheap halo pass below replaces it.
      ctx.shadowBlur = 0;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      analyser.getByteFrequencyData(dataArray);

      // Beat envelope: weighted bass energy, amplified, clamped 0..1.
      // Stronger hit -> higher envelope -> brighter glow (monotonic).
      let bassTarget = 0;
      if (isActive) {
        let weighted = 0;
        let weightSum = 0;
        for (let i = 0; i < bassBinCount; i += 1) {
          const w = 1 - (i / bassBinCount) * 0.5;
          weighted += (dataArray[i] ?? 0) * w;
          weightSum += w;
        }
        const bassNorm = weighted / weightSum / 255;
        bassTarget = Math.min(1, Math.pow(bassNorm, 2.4) * 1.25);
      }
      const envRate = bassTarget > stateRef.current.envelope ? 30 : isActive ? 12 : 4;
      stateRef.current.envelope = Math.max(
        0,
        Math.min(1, blend(stateRef.current.envelope, bassTarget, envRate, dt)),
      );
      publishBeat(stateRef.current.envelope);

      // Headroom cap: even a saturated bar stops at ~70% of panel height.
      const multiplier = isBlurred ? 0.74 : 0.7;
      const barWidth = width / barCount;
      let maxHeight = 0;
      for (let i = 0; i < barCount; i += 1) {
        let raw = 0;
        if (isActive) {
          // Quadratic bin range per bar (resolution concentrated at low
          // frequencies), scored by average+peak so transients hit hard
          // without every bar clipping to the same maximum.
          const t0 = i / barCount;
          const t1 = (i + 1) / barCount;
          const start = Math.floor(Math.pow(t0, 2) * mapCeiling);
          const end = Math.max(start + 1, Math.floor(Math.pow(t1, 2) * mapCeiling));
          let sum = 0;
          let peak = 0;
          const cappedEnd = Math.min(end, dataArray.length);
          for (let j = start; j < cappedEnd; j += 1) {
            const v = dataArray[j] ?? 0;
            sum += v;
            if (v > peak) peak = v;
          }
          const avg = sum / Math.max(1, cappedEnd - start);
          const combined = (peak * 0.4 + avg * 0.6) / 255;
          raw = Math.min(1, Math.pow(combined, 1.75) * 1.05);
        }
        const prev = stateRef.current.smoothed[i] ?? 0;
        // Attack follows the hit almost immediately; release is quicker
        // while playing so valleys fall between beats. While paused every
        // bar decays toward
        // the baseline over ~0.8-1.2s (decay-out, no sudden disappearance).
        const rate = raw > prev ? 26 : isActive ? 10 : 4.2;
        stateRef.current.smoothed[i] = blend(prev, raw, rate, dt);
        heights[i] = Math.max(0, (stateRef.current.smoothed[i] ?? 0) * height * multiplier);
        if ((heights[i] ?? 0) > maxHeight) maxHeight = heights[i] ?? 0;
      }

      // Single-geometry bars (v4) + beat bloom (v5): halo, body, and tip
      // share the exact same x, width, and (integer-snapped) top edge per
      // bin, so nothing can render as a floating square or a second/shadow
      // bar. The v5 bloom is a cached radial-gradient sprite (alpha 0 at
      // its rim) drawn additively behind the body, centred on each bar's
      // top edge in a wide faint layer plus a tighter core layer, so on a
      // strong beat every bar is enveloped by soft cyan light bleeding
      // outward above the skyline - like a festival lamp halo around a
      // shape, never a hard-edged duplicate bar. Bloom strength rides the
      // same bass envelope monotonically (stronger beat = stronger bloom)
      // and is scaled per bar by that bar's own smoothed value, so loud
      // peaks bloom harder than quiet bins. The body then draws over the
      // bloom's lower half, keeping the silhouette crisp like the v4 tip.
      const env = stateRef.current.envelope;

      if (!isBlurred) {
        if (!bloomSprite) {
          bloomSprite = document.createElement('canvas');
          bloomSprite.width = 128;
          bloomSprite.height = 128;
          const bctx = bloomSprite.getContext('2d');
          if (bctx) {
            const rg = bctx.createRadialGradient(64, 64, 0, 64, 64, 64);
            rg.addColorStop(0, 'rgba(0, 242, 255, 0.85)');
            rg.addColorStop(0.35, 'rgba(0, 200, 255, 0.38)');
            rg.addColorStop(0.65, 'rgba(0, 160, 255, 0.14)');
            rg.addColorStop(1, 'rgba(0, 140, 255, 0)');
            bctx.fillStyle = rg;
            bctx.fillRect(0, 0, 128, 128);
          }
        }
        if (bloomSprite) {
          const bloomEnv = Math.pow(env, 1.6);
          const wideAlpha = 0.04 + bloomEnv * 0.34;
          const coreAlpha = 0.06 + bloomEnv * 0.62;
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < barCount; i += 1) {
            const barH = Math.round(heights[i] ?? 0);
            if (barH < 4) continue;
            const barVal = stateRef.current.smoothed[i] ?? 0;
            const factor = 0.5 + 0.5 * barVal;
            const cx = i * barWidth + barWidth / 2;
            const topY = height - barH;
            // Wider than tall, like a lamp halo hugging the bar tops:
            // overlapping sprites merge into one soft band above the
            // skyline instead of per-bar vertical curtains.
            const wideW = Math.min(76, Math.max(28, barWidth * 7));
            const wideH = Math.min(84, Math.max(26, barH * 0.45), wideW * 1.35);
            ctx.globalAlpha = wideAlpha * factor;
            ctx.drawImage(bloomSprite, cx - wideW / 2, topY - wideH * 0.65, wideW, wideH);
            if (barH >= 6) {
              const coreW = Math.min(44, Math.max(16, barWidth * 3.2));
              const coreH = Math.min(54, Math.max(16, barH * 0.34), coreW * 1.4);
              ctx.globalAlpha = coreAlpha * factor;
              ctx.drawImage(bloomSprite, cx - coreW / 2, topY - coreH / 2, coreW, coreH);
            }
          }
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1;
        }
      }

      ctx.fillStyle = gradient;
      ctx.globalAlpha = isBlurred ? 0.85 : 0.82;
      for (let i = 0; i < barCount; i += 1) {
        const barH = Math.round(heights[i] ?? 0);
        if (barH > 0) {
          ctx.fillRect(i * barWidth, height - barH, Math.max(1, barWidth - 1), barH);
        }
      }
      ctx.globalAlpha = 1;

      if (!isBlurred) {
        // Beat tip (v4.1): a soft neon cap *inside* the bar's own top edge,
        // drawn from a cached 1xN gradient sprite (bright at the very top,
        // fading down into the body) in additive composite — no hard-edged
        // block, no separate square. Brightness rides the bass envelope:
        // stronger beat = brighter cap. Drawn with the same x/width/top as
        // the body, only ever downward from the bar's top edge.
        if (!tipSprite) {
          tipSprite = document.createElement('canvas');
          tipSprite.width = 1;
          tipSprite.height = 64;
          const sctx = tipSprite.getContext('2d');
          if (sctx) {
            const sg = sctx.createLinearGradient(0, 64, 0, 0);
            sg.addColorStop(0, 'rgba(0, 242, 255, 0)');
            sg.addColorStop(0.55, 'rgba(0, 242, 255, 0.45)');
            sg.addColorStop(1, ACCENT);
            sctx.fillStyle = sg;
            sctx.fillRect(0, 0, 1, 64);
          }
        }
        if (tipSprite) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.min(1, 0.18 + Math.pow(env, 1.35) * 0.82);
          for (let i = 0; i < barCount; i += 1) {
            const barH = Math.round(heights[i] ?? 0);
            if (barH >= 6) {
              const tipH = Math.min(barH, Math.max(3, Math.min(34, Math.round(barH * 0.3))));
              ctx.drawImage(
                tipSprite,
                i * barWidth,
                height - barH,
                Math.max(1, barWidth - 1),
                tipH,
              );
            }
          }
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1;
        }
      }

      // Settled after pause: park on the idle baseline and stop the loop
      // entirely (a replay restarts RAF via the isActive effect rerun).
      if (!isActive && stateRef.current.envelope <= 0.02 && maxHeight <= 2.5) {
        stateRef.current.envelope = 0;
        publishBeat(0);
        for (let i = 0; i < barCount; i += 1) stateRef.current.smoothed[i] = 0;
        drawIdle();
        return;
      }
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
    };
  }, [analyser, isActive, isBlurred]);

  return (
    <div ref={containerRef} className="w-full h-full">
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={
          isBlurred
            ? 'visualizer-blurred w-full h-full blur-2xl sm:blur-3xl scale-110 opacity-30'
            : 'w-full h-full opacity-80'
        }
      />
    </div>
  );
}
