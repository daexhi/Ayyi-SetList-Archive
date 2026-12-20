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

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let gradient: CanvasGradient | null = null;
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
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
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

    resize();
    const resizeObserver = new ResizeObserver(() => {
      resize();
      if (reducedMotion || !analyser) drawIdle();
    });
    resizeObserver.observe(container);

    // Reduced motion, or no analyser (CORS fallback): one static idle frame,
    // no RAF loop and no fake beat.
    if (reducedMotion || !analyser) {
      drawIdle();
      return () => resizeObserver.disconnect();
    }

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    // Bass bins up to ~200 Hz drive the beat envelope (kick/bass energy),
    // weighted toward the lowest bins where the kick lives.
    const binHz = analyser.context.sampleRate / Math.max(1, analyser.fftSize);
    const bassBinCount = Math.max(2, Math.min(32, Math.round(200 / Math.max(binHz, 1))));
    // Perceptual (log-like) mapping ceiling: energy above ~17 kHz is sparse;
    // stopping there keeps the right-hand bars alive instead of empty.
    const mapCeiling = Math.max(16, Math.floor(dataArray.length * 0.72));
    const gain = isBlurred ? 1.5 : 1.35;
    // Time-based asymmetric approach: fast attack, gentle release.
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
        bassTarget = Math.min(1, (weighted / weightSum / 255) * 1.5);
      }
      const envRate = bassTarget > stateRef.current.envelope ? 24 : isActive ? 6 : 4;
      stateRef.current.envelope = Math.max(
        0,
        Math.min(1, blend(stateRef.current.envelope, bassTarget, envRate, dt)),
      );

      const multiplier = isBlurred ? 1.2 : 0.85;
      const barWidth = width / barCount;
      let maxHeight = 0;
      for (let i = 0; i < barCount; i += 1) {
        let raw = 0;
        if (isActive) {
          // Log-like bin range per bar (resolution concentrated at low
          // frequencies), scored by peak+average so transients hit hard.
          const t0 = i / barCount;
          const t1 = (i + 1) / barCount;
          const start = Math.floor(Math.pow(t0, 3) * mapCeiling);
          const end = Math.max(start + 1, Math.floor(Math.pow(t1, 3) * mapCeiling));
          let sum = 0;
          let peak = 0;
          const cappedEnd = Math.min(end, dataArray.length);
          for (let j = start; j < cappedEnd; j += 1) {
            const v = dataArray[j] ?? 0;
            sum += v;
            if (v > peak) peak = v;
          }
          const avg = sum / Math.max(1, cappedEnd - start);
          raw = Math.min(1, ((peak * 0.65 + avg * 0.35) / 255) * gain);
        }
        const prev = stateRef.current.smoothed[i] ?? 0;
        // Attack follows the hit almost immediately; release is slower so
        // bars dance without jitter. While paused every bar decays toward
        // the baseline over ~0.8-1.2s (decay-out, no sudden disappearance).
        const rate = raw > prev ? 22 : isActive ? 7 : 4.2;
        stateRef.current.smoothed[i] = blend(prev, raw, rate, dt);
        heights[i] = Math.max(0, (stateRef.current.smoothed[i] ?? 0) * height * multiplier);
        if ((heights[i] ?? 0) > maxHeight) maxHeight = heights[i] ?? 0;
      }

      if (!isBlurred) {
        // Halo pass (cheap bloom): wider, slightly taller bars in additive
        // composite with the cached gradient; alpha follows the beat.
        // The blurred background canvas gets its bloom from CSS blur instead.
        const glowAlpha = 0.1 + Math.pow(stateRef.current.envelope, 1.35) * 0.55;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = glowAlpha;
        ctx.fillStyle = gradient;
        for (let i = 0; i < barCount; i += 1) {
          const barHeight = heights[i] ?? 0;
          if (barHeight > 0) {
            const haloHeight = Math.min(height, barHeight * 1.06 + 4);
            ctx.fillRect(
              i * barWidth - barWidth * 0.45,
              height - haloHeight,
              Math.max(2, barWidth * 1.9),
              haloHeight,
            );
          }
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = gradient;
      for (let i = 0; i < barCount; i += 1) {
        const barHeight = heights[i] ?? 0;
        if (barHeight > 0) {
          ctx.fillRect(i * barWidth, height - barHeight, Math.max(1, barWidth - 1), barHeight);
        }
      }

      if (!isBlurred) {
        // Bright bar tips: a thin solid-accent cap whose alpha rides the beat.
        ctx.globalAlpha = Math.min(0.85, 0.25 + stateRef.current.envelope * 0.6);
        ctx.fillStyle = ACCENT;
        for (let i = 0; i < barCount; i += 1) {
          const barHeight = heights[i] ?? 0;
          if (barHeight > 6) {
            ctx.fillRect(i * barWidth, height - barHeight, Math.max(2, barWidth - 1), 3);
          }
        }
        ctx.globalAlpha = 1;
      }

      // Settled after pause: park on the idle baseline and stop the loop
      // entirely (a replay restarts RAF via the isActive effect rerun).
      if (!isActive && stateRef.current.envelope <= 0.02 && maxHeight <= 2.5) {
        stateRef.current.envelope = 0;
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
