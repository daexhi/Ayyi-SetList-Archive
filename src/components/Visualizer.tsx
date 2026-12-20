/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useRef } from 'react';
import type { VisualizerMode } from '../types';
import { smoothValue } from '../lib/playerUtils';

interface VisualizerProps {
  analyser: AnalyserNode | null;
  isActive: boolean;
  isBlurred?: boolean;
  mode?: VisualizerMode;
  accent?: string;
}

const MAX_DPR = 2;
const BLURRED_BARS = 32;
const NORMAL_BARS = 48;

export default function Visualizer({
  analyser,
  isActive,
  isBlurred = false,
  mode = 'bars',
  accent = '#00f2ff',
}: VisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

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
    const barCount = isBlurred ? BLURRED_BARS : NORMAL_BARS;
    const smoothed = new Float32Array(barCount);

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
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
        grad.addColorStop(1, accent);
      }
    };

    const drawIdle = () => {
      ctx.clearRect(0, 0, width, height);
      if (!gradient) return;
      ctx.fillStyle = gradient;
      const barWidth = width / barCount;
      for (let i = 0; i < barCount; i += 1) {
        ctx.fillRect(i * barWidth, height - 2, Math.max(1, barWidth - 1), 2);
      }
    };

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);

    // Reduced motion or paused: draw a single static frame, run no RAF loop.
    if (reducedMotion || !isActive || !analyser) {
      drawIdle();
      return () => resizeObserver.disconnect();
    }

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    const timeArray = new Uint8Array(analyser.fftSize);
    let raf = 0;

    const draw = () => {
      raf = requestAnimationFrame(draw);
      ctx.clearRect(0, 0, width, height);
      if (!gradient) return;
      const useShadow = !isBlurred && width >= 768;
      ctx.shadowBlur = useShadow ? 15 : 0;
      ctx.shadowColor = accent;

      if (mode === 'waveform') {
        analyser.getByteTimeDomainData(timeArray);
        ctx.fillStyle = gradient;
        ctx.beginPath();
        const step = Math.ceil(timeArray.length / barCount);
        for (let i = 0; i < barCount; i += 1) {
          const value = (timeArray[i * step] ?? 128) / 128;
          const target = Math.abs(value - 1);
          smoothed[i] = smoothValue(smoothed[i] ?? 0, target);
          const barHeight = Math.max(2, (smoothed[i] ?? 0) * height);
          const barWidth = width / barCount;
          ctx.fillRect(i * barWidth, height - barHeight, Math.max(1, barWidth - 1), barHeight);
        }
        return;
      }

      analyser.getByteFrequencyData(dataArray);
      const multiplier = isBlurred ? 1.2 : 0.85;
      const step = Math.max(1, Math.floor(dataArray.length / barCount));
      if (mode === 'radial') {
        const cx = width / 2;
        const cy = height / 2;
        const baseRadius = Math.min(width, height) * 0.22;
        ctx.fillStyle = gradient;
        for (let i = 0; i < barCount; i += 1) {
          const value = (dataArray[i * step] ?? 0) / 255;
          smoothed[i] = smoothValue(smoothed[i] ?? 0, value);
          const len = Math.max(2, (smoothed[i] ?? 0) * height * 0.35 * multiplier);
          const angle = (i / barCount) * Math.PI * 2;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(angle);
          ctx.fillRect(-1.5, -baseRadius - len, 3, len);
          ctx.restore();
        }
        return;
      }

      ctx.fillStyle = gradient;
      const barWidth = width / barCount;
      for (let i = 0; i < barCount; i += 1) {
        const value = (dataArray[i * step] ?? 0) / 255;
        smoothed[i] = smoothValue(smoothed[i] ?? 0, value);
        const barHeight = Math.max(0, (smoothed[i] ?? 0) * height * multiplier);
        if (barHeight > 0) {
          ctx.fillRect(i * barWidth, height - barHeight, Math.max(1, barWidth - 1), barHeight);
        }
      }
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
    };
  }, [analyser, isActive, isBlurred, mode, accent]);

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
