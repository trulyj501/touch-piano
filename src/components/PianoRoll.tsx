import React, { useEffect, useMemo, useRef } from "react";
import type { MidiTrack } from "../types";

interface PianoRollProps {
  tracks: MidiTrack[];
  mutedTracks: Set<string>;
  soloTrack: string | null;
  duration: number;
  currentTime: number;
  isPlaying: boolean;
  pixelsPerSecond: number;
  onSeek: (timeSec: number) => void;
}

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const BLACK_KEYS = new Set([1, 3, 6, 8, 10]);

const KEY_WIDTH = 56;
const RULER_HEIGHT = 28;
const ROW_HEIGHT = 12;

export const PianoRoll: React.FC<PianoRollProps> = ({
  tracks,
  mutedTracks,
  soloTrack,
  duration,
  currentTime,
  isPlaying,
  pixelsPerSecond,
  onSeek,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const visibleTracks = useMemo(() => {
    return tracks.filter((t) => {
      if (soloTrack) return t.id === soloTrack;
      return !mutedTracks.has(t.id);
    });
  }, [tracks, mutedTracks, soloTrack]);

  // Compute pitch range across all tracks so view stays stable when toggling tracks
  const { minPitch, maxPitch } = useMemo(() => {
    let min = 127;
    let max = 0;
    for (const t of tracks) {
      for (const n of t.notes) {
        if (n.pitch < min) min = n.pitch;
        if (n.pitch > max) max = n.pitch;
      }
    }
    if (min > max) {
      return { minPitch: 48, maxPitch: 84 };
    }
    return {
      minPitch: Math.max(21, min - 4),
      maxPitch: Math.min(108, max + 4),
    };
  }, [tracks]);

  const pitchCount = maxPitch - minPitch + 1;
  const contentWidth = Math.max(820, Math.ceil((duration + 2) * pixelsPerSecond));
  const totalWidth = KEY_WIDTH + contentWidth;
  const totalHeight = RULER_HEIGHT + pitchCount * ROW_HEIGHT;

  // Auto-follow playhead while playing
  useEffect(() => {
    if (!isPlaying || !scrollRef.current) return;
    const container = scrollRef.current;
    const playheadX = KEY_WIDTH + currentTime * pixelsPerSecond;
    const viewLeft = container.scrollLeft;
    const viewWidth = container.clientWidth;
    if (playheadX > viewLeft + viewWidth * 0.8 || playheadX < viewLeft + KEY_WIDTH) {
      container.scrollLeft = Math.max(0, playheadX - viewWidth * 0.25);
    }
  }, [currentTime, isPlaying, pixelsPerSecond]);

  // Draw piano roll canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = totalWidth * dpr;
    canvas.height = totalHeight * dpr;
    canvas.style.width = `${totalWidth}px`;
    canvas.style.height = `${totalHeight}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Background rows
    ctx.fillStyle = "#0e121e";
    ctx.fillRect(0, 0, totalWidth, totalHeight);

    const activePitches = new Set<number>();
    for (const track of visibleTracks) {
      for (const note of track.notes) {
        if (currentTime >= note.start && currentTime <= note.end) {
          activePitches.add(note.pitch);
        }
      }
    }

    for (let pitch = maxPitch; pitch >= minPitch; pitch--) {
      const rowIdx = maxPitch - pitch;
      const y = RULER_HEIGHT + rowIdx * ROW_HEIGHT;
      const pc = pitch % 12;
      const isBlack = BLACK_KEYS.has(pc);

      // Grid row fill
      ctx.fillStyle = isBlack ? "#111626" : "#151b2e";
      ctx.fillRect(KEY_WIDTH, y, contentWidth, ROW_HEIGHT);

      // Horizontal separator (brighter on C notes)
      ctx.strokeStyle = pc === 0 ? "rgba(148, 163, 184, 0.24)" : "rgba(148, 163, 184, 0.06)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(KEY_WIDTH, y + ROW_HEIGHT);
      ctx.lineTo(totalWidth, y + ROW_HEIGHT);
      ctx.stroke();

      // Piano keyboard key on left
      const isActive = activePitches.has(pitch);
      if (isActive) {
        ctx.fillStyle = "#818cf8";
      } else if (isBlack) {
        ctx.fillStyle = "#1e2438";
      } else {
        ctx.fillStyle = "#e2e8f0";
      }
      ctx.fillRect(0, y, KEY_WIDTH - 2, ROW_HEIGHT - 1);

      // Label C notes
      if (pc === 0) {
        const octave = Math.floor(pitch / 12) - 1;
        ctx.fillStyle = isActive ? "#ffffff" : "#334155";
        ctx.font = "600 9px ui-monospace, SFMono-Regular, monospace";
        ctx.fillText(`${NOTE_NAMES[pc]}${octave}`, 6, y + ROW_HEIGHT - 2.5);
      }
    }

    // 2. Vertical time grid & top ruler
    ctx.fillStyle = "#0b0f1a";
    ctx.fillRect(0, 0, totalWidth, RULER_HEIGHT);

    const stepSec = pixelsPerSecond >= 90 ? 1 : pixelsPerSecond >= 45 ? 2 : 5;
    for (let s = 0; s <= duration + 2; s += stepSec) {
      const x = KEY_WIDTH + s * pixelsPerSecond;
      ctx.strokeStyle = s % (stepSec * 2) === 0 ? "rgba(148, 163, 184, 0.16)" : "rgba(148, 163, 184, 0.07)";
      ctx.beginPath();
      ctx.moveTo(x, RULER_HEIGHT);
      ctx.lineTo(x, totalHeight);
      ctx.stroke();

      // Ruler tick & timestamp
      const mins = Math.floor(s / 60);
      const secs = Math.floor(s % 60);
      const label = `${mins}:${secs.toString().padStart(2, "0")}`;
      ctx.fillStyle = "#94a3b8";
      ctx.font = "500 10px ui-monospace, SFMono-Regular, monospace";
      ctx.fillText(label, x + 4, 18);
    }

    // Top-left corner badge
    ctx.fillStyle = "#13192b";
    ctx.fillRect(0, 0, KEY_WIDTH, RULER_HEIGHT);
    ctx.fillStyle = "#64748b";
    ctx.font = "600 10px sans-serif";
    ctx.fillText("KEYS", 13, 18);

    // 3. Notes
    for (const track of visibleTracks) {
      for (const note of track.notes) {
        if (note.pitch < minPitch || note.pitch > maxPitch) continue;
        const x = KEY_WIDTH + note.start * pixelsPerSecond;
        const w = Math.max(3, (note.end - note.start) * pixelsPerSecond);
        const y = RULER_HEIGHT + (maxPitch - note.pitch) * ROW_HEIGHT + 1;
        const h = ROW_HEIGHT - 2;
        const isHit = currentTime >= note.start && currentTime <= note.end;

        ctx.fillStyle = isHit ? "#ffffff" : track.color;
        ctx.globalAlpha = isHit ? 1 : 0.45 + (note.velocity / 127) * 0.55;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 2.5);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 4. Playhead line
    const playheadX = KEY_WIDTH + currentTime * pixelsPerSecond;
    ctx.strokeStyle = "#f43f5e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playheadX, 0);
    ctx.lineTo(playheadX, totalHeight);
    ctx.stroke();

    // Playhead triangle cap
    ctx.fillStyle = "#f43f5e";
    ctx.beginPath();
    ctx.moveTo(playheadX - 6, 0);
    ctx.lineTo(playheadX + 6, 0);
    ctx.lineTo(playheadX, 10);
    ctx.closePath();
    ctx.fill();
  }, [
    visibleTracks,
    minPitch,
    maxPitch,
    duration,
    currentTime,
    pixelsPerSecond,
    totalWidth,
    totalHeight,
    contentWidth,
  ]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    if (clickX < KEY_WIDTH) return;
    const timeSec = Math.max(0, Math.min(duration, (clickX - KEY_WIDTH) / pixelsPerSecond));
    onSeek(timeSec);
  };

  return (
    <div
      ref={scrollRef}
      className="relative max-h-[440px] w-full overflow-auto rounded-xl border border-slate-800/90 bg-[#0b0f1a] shadow-inner"
    >
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        className="block cursor-pointer"
        title="클릭하여 재생 위치를 이동하세요"
      />
    </div>
  );
};
