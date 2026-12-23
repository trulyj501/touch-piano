import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Columns2,
  Disc3,
  Download,
  Music,
  Pause,
  Play,
  RotateCcw,
  Settings,
  SkipForward,
  Square,
  Upload,
  Video,
  Volume2,
  X,
} from "lucide-react";
import {
  BalladTouchEngine,
  type BalladStepsPayload,
  type InstrumentSoundMode,
  type MusicStep,
} from "../audio/BalladTouchEngine";
import {
  BUILTIN_SONGS,
  HYMN_SONGS,
  KIDS_CONCERT_SONGS,
} from "../data/builtinSongs";
import { HYMN_LYRICS_BY_ID } from "../data/hymnSongs";
import { Perlin3D } from "../visual/perlin3d";

export interface SavedJobItem {
  job_id: string;
  label: string;
}

interface MoonlightTouchPianoProps {
  initialSongId?: string;
  savedJobs: SavedJobItem[];
  onOpenStudio: () => void;
}

const SOLFEGE_PADS: Array<{ ko: string; en: string; rgb: string }> = [
  { ko: "도", en: "C", rgb: "236, 152, 108" },
  { ko: "레", en: "D", rgb: "236, 192, 98" },
  { ko: "미", en: "E", rgb: "148, 212, 128" },
  { ko: "파", en: "F", rgb: "92, 212, 178" },
  { ko: "솔", en: "G", rgb: "86, 206, 226" },
  { ko: "라", en: "A", rgb: "116, 168, 238" },
  { ko: "시", en: "B", rgb: "172, 136, 236" },
  { ko: "도", en: "C↑", rgb: "232, 134, 176" },
];

function midiToSolfegePad(
  midi: number,
  highCThreshold = 84,
): {
  padIdx: number;
  ko: string;
  en: string;
  rgb: string;
} {
  const pc = ((midi % 12) + 12) % 12;
  switch (pc) {
    case 0:
      return midi >= highCThreshold
        ? { padIdx: 7, ...SOLFEGE_PADS[7] }
        : { padIdx: 0, ...SOLFEGE_PADS[0] };
    case 1:
      return { padIdx: 0, ko: "도♯", en: "C#", rgb: SOLFEGE_PADS[0].rgb };
    case 2:
      return { padIdx: 1, ...SOLFEGE_PADS[1] };
    case 3:
      return { padIdx: 2, ko: "미♭", en: "Eb", rgb: SOLFEGE_PADS[2].rgb };
    case 4:
      return { padIdx: 2, ...SOLFEGE_PADS[2] };
    case 5:
      return { padIdx: 3, ...SOLFEGE_PADS[3] };
    case 6:
      return { padIdx: 3, ko: "파♯", en: "F#", rgb: SOLFEGE_PADS[3].rgb };
    case 7:
      return { padIdx: 4, ...SOLFEGE_PADS[4] };
    case 8:
      return { padIdx: 4, ko: "솔♯", en: "G#", rgb: SOLFEGE_PADS[4].rgb };
    case 9:
      return { padIdx: 5, ...SOLFEGE_PADS[5] };
    case 10:
      return { padIdx: 6, ko: "시♭", en: "Bb", rgb: SOLFEGE_PADS[6].rgb };
    default:
      return { padIdx: 6, ...SOLFEGE_PADS[6] };
  }
}

const RHYTHMIC_DIRECT_SONG_IDS = new Set([
  "mp_mozart_twinkle",
  "mp_amazing_grace",
  "mp_happy_birthday_jazz",
  "mp_canon_d",
  "kids_chopsticks",
  "kids_airplane",
  "kids_school_bell",
  "hymn_nearer_my_god",
  "hymn_what_a_friend",
  "hymn_how_great_thou_art",
  "hymn_silent_night",
]);

interface SyncedLyricLine {
  text: string;
  startStep: number;
  endStep: number;
  /** Maps stepIndex -> number of characters (from start of `text`) sung so far */
  progressByStep: Array<[number, number]>;
}

const AMAZING_GRACE_LYRICS: SyncedLyricLine[] = [
  {
    text: "나 같은 죄인 살리신",
    startStep: 0,
    endStep: 8,
    progressByStep: [
      [0, 1],  // 나
      [1, 3],  // 나 같
      [2, 4],  // 나 같은
      [3, 4],
      [4, 6],  // 나 같은 죄
      [5, 7],  // 나 같은 죄인
      [6, 9],  // 나 같은 죄인 살
      [7, 10], // 나 같은 죄인 살리
      [8, 11], // 나 같은 죄인 살리신
    ],
  },
  {
    text: "주 은혜 놀라워",
    startStep: 9,
    endStep: 15,
    progressByStep: [
      [9, 1],  // 주
      [10, 3], // 주 은
      [11, 4], // 주 은혜
      [12, 4],
      [13, 6], // 주 은혜 놀
      [14, 7], // 주 은혜 놀라
      [15, 8], // 주 은혜 놀라워
    ],
  },
  {
    text: "잃었던 생명 찾았고",
    startStep: 16,
    endStep: 26,
    progressByStep: [
      [16, 1],  // 잃 (B4)
      [17, 2],  // 잃었 (D5-B4 슬러)
      [18, 2],
      [19, 3],  // 잃었던 (D5-B4 슬러)
      [20, 3],
      [21, 5],  // 잃었던 생 (G4)
      [22, 6],  // 잃었던 생명 (D4)
      [23, 8],  // 잃었던 생명 찾 (E4-G4 슬러)
      [24, 8],
      [25, 9],  // 잃었던 생명 찾았 (E4)
      [26, 10], // 잃었던 생명 찾았고 (D4)
    ],
  },
  {
    text: "광명을 얻었네",
    startStep: 27,
    endStep: 41,
    progressByStep: [
      [27, 1], // 광
      [28, 2], // 광명
      [29, 3], // 광명을
      [30, 3],
      [31, 5], // 광명을 얻
      [32, 6], // 광명을 얻었
      [33, 7], // 광명을 얻었네
    ],
  },
];

// Exact Touch Pianist "parliament" color theme (from offerings2.json)
const PARLIAMENT_BG: [number, number, number] = [4, 8, 10]; // #04080a
const PARLIAMENT_NOTES: [number, number, number][] = [
  [19, 37, 49],   // 0: #132531
  [7, 58, 75],    // 1: #073a4b
  [3, 64, 66],    // 2: #034042
  [63, 99, 56],   // 3: #3f6338
  [202, 189, 71], // 4: #cabd47
];

function getPolyphonyTintIndex(noteIdxInChord: number, chordLen: number): number {
  if (chordLen <= 1) return 4;
  if (chordLen === 2) return noteIdxInChord === 0 ? 1 : 4;
  if (chordLen === 3) return [1, 2, 4][noteIdxInChord];
  if (chordLen === 4) return [1, 2, 3, 4][noteIdxInChord];
  return Math.max(0, 4 - Math.min(chordLen - 1 - noteIdxInChord, 4));
}

interface NoteVis {
  bunchIndex: number;
  curX: number; // world X in normalized screen-width units (c)
  curY: number; // normalized 0..1 Y
  midi: number;
  velocity: number; // 0..1
  durationMs: number;
  holdUntilPedalReset: boolean;
  sizeMul: number; // vel * 0.96
  scaleMul: number;
  bubbleScale: number;
  alpha: number;
  tintIndex: number;
  isPlayed: boolean;
  playedAtMs: number;
  sustainMs: number;
  releasingAtMs: number; // >0 when pedalReset lifts the damper pedal
  emitParticlesAllowed: boolean;
  isFollower: boolean;
  followerIndex?: number;
  hasFollowers?: boolean;
}

interface SoundRipple {
  x: number;
  y: number;
  startR: number;
  endR: number;
  tintIndex: number;
  bornAt: number;
  durationMs: number;
}

interface DecayParticle {
  x: number; // screen X
  y: number; // screen Y
  scale: number; // pixel diameter
  alpha: number;
  tintIndex: number;
  perlinZ: number;
}

interface BgBokehSprite {
  x: number; // screen X
  y: number; // screen Y
  radius: number;
  speedMul: number; // 0.7 or 0.5
  tintIndex: 0 | 1;
  blurHi: boolean;
}

interface MiniScoreDot {
  bunchIndex: number;
  normX: number; // 0..1 across song
  normY: number; // 0..1 pitch height (0=top, 1=bottom)
  tintIndex: number;
  radius: number;
}

interface PipeBarVis {
  bunchIndex: number;
  posX: number; // calm, even linear step coordinate
  normY: number; // expressive eye-level pitch Y (0.26..0.72)
  noteCount: number; // unique chord tones in anchor (1 = single note, 2+ = chord)
  pearlCount: number; // unused legacy field kept minimal
  spanNorm: number; // normalized vertical chord height (0 for single note)
  durationMs: number; // real note duration for expressive bar length
  segColors: Array<[number, number, number]>; // top-to-bottom solfege RGB per segment
  velocity: number; // 0..1
  tintIndex: number;
  scaleMul: number;
  alpha: number;
  isPlayed: boolean;
}

/** Pre-bake a crisp, matte-black LP vinyl platter with metallic strobe rim & micro-grooves */
function generateVinylPlatterSprite(size = 768): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const cx = size * 0.5;
  const cy = size * 0.5;
  const outerR = size * 0.485;

  // Brushed gunmetal aluminum outer platter rim
  const rimGrad = ctx.createRadialGradient(cx, cy, outerR * 0.94, cx, cy, outerR);
  rimGrad.addColorStop(0, "#1c2026");
  rimGrad.addColorStop(0.55, "#3a414c");
  rimGrad.addColorStop(1, "#14171c");
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fill();

  // Subtle DJ strobe dots around outer metallic bevel
  ctx.fillStyle = "rgba(218, 224, 232, 0.34)";
  const dotCount = 72;
  for (let i = 0; i < dotCount; i += 1) {
    const a = (i / dotCount) * Math.PI * 2;
    const dx = cx + Math.cos(a) * (outerR * 0.972);
    const dy = cy + Math.sin(a) * (outerR * 0.972);
    ctx.beginPath();
    ctx.arc(dx, dy, i % 2 === 0 ? 1.7 : 1.0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Matte obsidian vinyl disc
  const vinylR = outerR * 0.945;
  const discGrad = ctx.createRadialGradient(cx, cy, vinylR * 0.25, cx, cy, vinylR);
  discGrad.addColorStop(0, "#0b0c10");
  discGrad.addColorStop(0.6, "#101218");
  discGrad.addColorStop(1, "#07080b");
  ctx.fillStyle = discGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, vinylR, 0, Math.PI * 2);
  ctx.fill();

  // Delicate concentric micro-grooves
  const labelR = vinylR * 0.33;
  for (let r = labelR + 10; r < vinylR - 6; r += 5.2) {
    const isBandGap = Math.abs(r - vinylR * 0.56) < 4 || Math.abs(r - vinylR * 0.78) < 4;
    ctx.strokeStyle = isBandGap
      ? "rgba(255, 245, 225, 0.085)"
      : "rgba(255, 255, 255, 0.032)";
    ctx.lineWidth = isBandGap ? 1.4 : 0.85;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Warm vintage champagne-amber center record label
  const labelGrad = ctx.createRadialGradient(cx - labelR * 0.2, cy - labelR * 0.2, 6, cx, cy, labelR);
  labelGrad.addColorStop(0, "#d8b46e");
  labelGrad.addColorStop(0.7, "#9c7236");
  labelGrad.addColorStop(1, "#5c3f1b");
  ctx.fillStyle = labelGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, labelR, 0, Math.PI * 2);
  ctx.fill();

  // Inner label decorative hairline ring
  ctx.strokeStyle = "rgba(20, 14, 8, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, labelR * 0.88, 0, Math.PI * 2);
  ctx.stroke();

  // Center metallic spindle hole
  ctx.fillStyle = "#181a20";
  ctx.beginPath();
  ctx.arc(cx, cy, labelR * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(235, 220, 185, 0.6)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  return c;
}

function formatDurationKorean(sec: number): string {
  const s = Math.max(1, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return `${rem}초`;
  return `${m}분 ${rem}초`;
}

/** Pre-bake 128x128 tinted circlef sprite (exact 1:1 parity with res/circlef.png) */
function createCircleSprite(
  rgb: [number, number, number],
  blurType: "note" | "blurlo" | "blurhi",
): HTMLCanvasElement {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return c;

  const [r, g, b] = rgb;
  const cx = 64;
  const cy = 64;

  if (blurType === "note") {
    // Soft luminous outer halo (Touch Pianist glow) + crisp solid core
    const halo = ctx.createRadialGradient(cx, cy, 24, cx, cy, 62);
    halo.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.34)`);
    halo.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.12)`);
    halo.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, 62, 0, Math.PI * 2);
    ctx.fill();

    const grad = ctx.createRadialGradient(cx, cy, 32, cx, cy, 37);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 1)`);
    grad.addColorStop(0.68, `rgba(${r}, ${g}, ${b}, 0.82)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 37, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Subtle dark-tinted background bokeh (low alpha so 24 ADD sprites never wash out the dark bg)
    const inner = blurType === "blurlo" ? 8 : 2;
    const alpha = blurType === "blurlo" ? 0.14 : 0.09;
    const grad = ctx.createRadialGradient(cx, cy, inner, cx, cy, 63);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha})`);
    grad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, ${alpha * 0.4})`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 63, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

/**
 * Cross-browser smooth Concert Hall background (uses pure radial/linear gradients instead of
 * ctx.filter blur so iOS Safari never renders hard rectangular edges or unblurred bands).
 */
function generateTouchPianistBg(w: number, h: number): HTMLCanvasElement {
  const bgCanvas = document.createElement("canvas");
  bgCanvas.width = Math.max(1, Math.floor(w));
  bgCanvas.height = Math.max(1, Math.floor(h));
  const ctx = bgCanvas.getContext("2d");
  if (!ctx) return bgCanvas;

  // 1) Deep petrol-black base
  const [br, bg, bb] = PARLIAMENT_BG;
  const [c0r, c0g, c0b] = PARLIAMENT_NOTES[0];
  const [c1r, c1g, c1b] = PARLIAMENT_NOTES[1];
  const [c2r, c2g, c2b] = PARLIAMENT_NOTES[2];

  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0, `rgb(${br}, ${bg}, ${bb})`);
  baseGrad.addColorStop(0.28, `rgb(${Math.round((br + c0r) * 0.5)}, ${Math.round((bg + c0g) * 0.5)}, ${Math.round((bb + c0b) * 0.5)})`);
  baseGrad.addColorStop(0.55, `rgb(${c0r}, ${c0g}, ${c0b})`);
  baseGrad.addColorStop(0.82, `rgb(${Math.round((br + c0r) * 0.55)}, ${Math.round((bg + c0g) * 0.55)}, ${Math.round((bb + c0b) * 0.55)})`);
  baseGrad.addColorStop(1, `rgb(${br}, ${bg}, ${bb})`);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // 2) Soft atmospheric teal/petrol depth clouds (smooth radial falloff, zero hard edges)
  const minDim = Math.min(w, h);
  const maxDim = Math.max(w, h);
  const clouds: Array<{ x: number; y: number; r: number; rgb: [number, number, number]; a: number }> = [
    { x: w * 0.34, y: h * 0.38, r: maxDim * 0.52, rgb: [c1r, c1g, c1b], a: 0.42 },
    { x: w * 0.68, y: h * 0.62, r: maxDim * 0.54, rgb: [c2r, c2g, c2b], a: 0.34 },
    { x: w * 0.5, y: h * 0.5, r: minDim * 0.65, rgb: [c1r, c1g, c1b], a: 0.22 },
  ];
  for (const cl of clouds) {
    const g = ctx.createRadialGradient(cl.x, cl.y, 0, cl.x, cl.y, cl.r);
    g.addColorStop(0, `rgba(${cl.rgb[0]}, ${cl.rgb[1]}, ${cl.rgb[2]}, ${cl.a})`);
    g.addColorStop(0.55, `rgba(${cl.rgb[0]}, ${cl.rgb[1]}, ${cl.rgb[2]}, ${(cl.a * 0.35).toFixed(3)})`);
    g.addColorStop(1, `rgba(${br}, ${bg}, ${bb}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  // 3) Smooth outer vignette framing (adapts cleanly to both portrait mobile and landscape desktop)
  const vig = ctx.createRadialGradient(
    w * 0.5,
    h * 0.5,
    minDim * 0.22,
    w * 0.5,
    h * 0.5,
    maxDim * 0.72,
  );
  vig.addColorStop(0, "rgba(4, 8, 10, 0)");
  vig.addColorStop(1, "rgba(3, 8, 12, 0.76)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // 4) Subtle ±3 RGB organic grain
  try {
    const img = ctx.getImageData(0, 0, bgCanvas.width, bgCanvas.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = Math.random() * 6 - 3;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    }
    ctx.putImageData(img, 0, 0);
  } catch {
    // Ignore if unavailable
  }

  return bgCanvas;
}

export const MoonlightTouchPiano: React.FC<MoonlightTouchPianoProps> = ({
  initialSongId,
  savedJobs,
  onOpenStudio,
}) => {
  const [selectedSongId, setSelectedSongId] = useState<string>(
    initialSongId || "moonlight",
  );
  const [customTitle, setCustomTitle] = useState<string | null>(null);
  const [profile, setProfile] = useState<"ballad_arp" | "ballad_pulse">("ballad_arp");
  const [granularity, setGranularity] = useState<"beat" | "half_bar">("half_bar");
  const [visualTheme, setVisualTheme] = useState<"concert" | "pipes" | "vinyl" | "duo">("concert");
  const visualThemeRef = useRef<"concert" | "pipes" | "vinyl" | "duo">("concert");
  const [soundMode, setSoundMode] = useState<InstrumentSoundMode>("piano");
  const [instrumentLoading, setInstrumentLoading] = useState(false);
  const vinylSpriteRef = useRef<HTMLCanvasElement | null>(null);
  const [payload, setPayload] = useState<BalladStepsPayload>(BUILTIN_SONGS[0].payload);
  const [loadingSong, setLoadingSong] = useState(false);

  const [audioReady, setAudioReady] = useState(false);
  const [sampleProgress, setSampleProgress] = useState({ loaded: 0, total: 26 });
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [tempoZone, setTempoZone] = useState<"slow" | "steady" | "fast">("steady");
  const tempoZoneRef = useRef<"slow" | "steady" | "fast">("steady");
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const isAutoPlayingRef = useRef(false);
  isAutoPlayingRef.current = isAutoPlaying;
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [recordedVideo, setRecordedVideo] = useState<{ url: string; filename: string } | null>(
    null,
  );
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordAutoStopTimerRef = useRef<number | null>(null);
  const recordedUrlRef = useRef<string | null>(null);
  const stageOverlayRef = useRef<{
    isRecording: boolean;
    activeSongMeta: { composer: string; title: string };
    activeSongLabel: string;
    activeAmazingGraceLyric: {
      isPrelude: boolean;
      sung: string;
      rest: string;
      nextLine: string | null;
    } | null;
    tempoZone: "slow" | "steady" | "fast";
    currentStepIdx: number;
    totalSteps: number;
    showFinaleCard: boolean;
    finaleStats: { elapsedSec: number; steps: number };
  }>({
    isRecording: false,
    activeSongMeta: { composer: "", title: "" },
    activeSongLabel: "",
    activeAmazingGraceLyric: null,
    tempoZone: "steady",
    currentStepIdx: 0,
    totalSteps: 1,
    showFinaleCard: false,
    finaleStats: { elapsedSec: 0, steps: 0 },
  });
  const [showSettings, setShowSettings] = useState(false);
  const [cooldownMs, setCooldownMs] = useState(120);
  const [edgeSafeZonePx, setEdgeSafeZonePx] = useState(32);
  const [smartRhythmEnabled, setSmartRhythmEnabled] = useState(true);
  const isRhythmicSongRef = useRef(false);
  const duoSidesRef = useRef<Array<"left" | "right">>([]);
  duoSidesRef.current = useMemo(
    () =>
      payload.steps.map((s) => {
        const uniqueCount = new Set(s.anchor.notes.map((n) => n.midi)).size;
        return uniqueCount >= 2 ? "left" : "right";
      }),
    [payload],
  );

  // Finale / Completion state
  const [isCompleted, setIsCompleted] = useState(false);
  const [showFinaleCard, setShowFinaleCard] = useState(false);
  const [finaleStats, setFinaleStats] = useState<{ elapsedSec: number; steps: number }>({
    elapsedSec: 0,
    steps: 0,
  });
  const finaleTimerRef = useRef<number | null>(null);
  const playStartedAtRef = useRef<number | null>(null);
  const duoChordGraceTimerRef = useRef<number | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BalladTouchEngine | null>(null);
  const autoTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Pre-baked sprites & authentic 3D Perlin Noise instance
  const perlinRef = useRef<Perlin3D>(new Perlin3D());
  const noteSpritesRef = useRef<HTMLCanvasElement[] | null>(null);
  const bokehLoSpritesRef = useRef<HTMLCanvasElement[] | null>(null);
  const bokehHiSpritesRef = useRef<HTMLCanvasElement[] | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgBokehRef = useRef<BgBokehSprite[]>([]);

  const perfRef = useRef({
    camAtPixel: 0,
    nextTargetBunchIndex: 0,
    bunchPositions: [] as number[],
    notes: [] as NoteVis[],
    miniDots: [] as MiniScoreDot[],
    particles: [] as DecayParticle[],
    ripples: [] as SoundRipple[],
    completedAtPerf: 0,
    isCompleted: false,
    lastFrameTime: 0,
    followerAutoCam: false,
    followerStartCam: 0,
    followerTargetCam: 0,
    followerStartPerf: 0,
    followerDurMs: 0,
    lastTriggerPerf: 0,
    expectedNextIntervalMs: 420,
    vinylAngle: 0,
    vinylBoost: 0,
    vinylGlow: 0,
    djEqBars: new Array<number>(48).fill(0),
    djRipples: [] as Array<{ r: number; maxR: number; alpha: number; color: string }>,
    padGlow: new Array<number>(8).fill(0),
    padPress: new Array<number>(8).fill(0),
    padColor: new Array<string>(8).fill("86, 206, 222"),
    padWaves: [] as Array<{ cx: number; cy: number; r: number; alpha: number; color: string }>,
    cdjPress: 0,
    cdjGlow: 0,
    cdjColor: "86, 206, 222",
    cdjAngle: 0,
    vuLeft: 0,
    vuRight: 0,
    highCThreshold: 84,
    pipeStageGlow: 0,
    pipeRipples: [] as Array<{
      x: number;
      rx: number;
      maxRx: number;
      alpha: number;
      rgb: string;
    }>,
    pipeSparks: [] as Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      alpha: number;
      rgb: string;
    }>,
    pianoKeyGlow: new Array<number>(128).fill(0),
    pianoKeyColor: new Array<string>(128).fill("240, 208, 138"),
    pipeStepPositions: [] as number[],
    pipeBars: [] as PipeBarVis[],
    pipeCamPos: 0,
    pipeGlideActive: false,
    pipeGlideStartPos: 0,
    pipeGlideTargetPos: 0,
    pipeGlideStartPerf: 0,
    pipeGlideDurMs: 760,
    pipeTargetNormY: 0.5,
    pipeHitRipples: [] as Array<{
      normY: number;
      r: number;
      maxR: number;
      alpha: number;
      rgb: [number, number, number];
    }>,
    duoSides: [] as Array<"left" | "right">,
    duoFocus: -1,
    duoLeftAmt: 1,
    duoRightAmt: 0,
    duoStarX: 0.25,
    duoStarY: 0.54,
    duoStarAppear: 1,
    duoStarScale: 1,
    duoStarRot: 0,
    duoTrail: [] as Array<{ x: number; y: number; size: number; alpha: number; rgb: string }>,
    duoFades: [] as Array<{ x: number; y: number; dia: number; alpha: number; spriteIdx: number }>,
    duoMissFx: [] as Array<{ x: number; y: number; ageMs: number; durMs: number }>,
    duoLeftFlash: 0,
    duoRightFlash: 0,
    duoGuidePulse: 0,
    duoLastTap: null as { side: "left" | "right"; x: number; y: number } | null,
    duoRipples: [] as Array<{
      x: number;
      y: number;
      r: number;
      maxR: number;
      alpha: number;
      rgb: string;
      doubleRing: boolean;
    }>,
    duoMotes: [] as Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      alpha: number;
      rgb: string;
    }>,
  });

  const initBgBokeh = (w: number, h: number) => {
    const d = (h / 768) * 5;
    const list: BgBokehSprite[] = [];
    // Layer 1: 10 circleblurlo sprites, 0.7x speed, dark notes[0]/notes[1] tint
    for (let i = 0; i < 10; i++) {
      const sc = (0.7 + Math.random() * 0.8) * d;
      list.push({
        x: Math.random() * w,
        y: Math.random() * h,
        radius: 64 * sc,
        speedMul: 0.7,
        tintIndex: (Math.random() < 0.5 ? 0 : 1) as 0 | 1,
        blurHi: false,
      });
    }
    // Layer 2: 14 circleblurhi sprites, 0.5x speed, dark notes[0]/notes[1] tint
    for (let i = 0; i < 14; i++) {
      const sc = (0.5 + Math.random() * 0.6) * d;
      list.push({
        x: Math.random() * w,
        y: Math.random() * h,
        radius: 64 * sc,
        speedMul: 0.5,
        tintIndex: (Math.random() < 0.5 ? 0 : 1) as 0 | 1,
        blurHi: true,
      });
    }
    bgBokehRef.current = list;
  };

  const clearFinaleState = () => {
    if (finaleTimerRef.current !== null) {
      window.clearTimeout(finaleTimerRef.current);
      finaleTimerRef.current = null;
    }
    playStartedAtRef.current = null;
    perfRef.current.isCompleted = false;
    perfRef.current.completedAtPerf = 0;
    setIsCompleted(false);
    setShowFinaleCard(false);
  };

  const rebuildVisualScore = (data: BalladStepsPayload) => {
    const steps = data.steps;
    const st = perfRef.current;
    st.camAtPixel = 0;
    st.nextTargetBunchIndex = 0;
    st.particles = [];
    st.pianoKeyGlow.fill(0);
    st.ripples = [];
    st.followerAutoCam = false;
    st.lastTriggerPerf = 0;
    st.expectedNextIntervalMs = 420;
    st.pipeCamPos = 0;
    st.pipeGlideActive = false;
    st.pipeHitRipples = [];
    st.duoSides = [];
    st.duoFocus = -1;
    st.duoLeftAmt = 1;
    st.duoRightAmt = 0;
    st.duoStarX = 0.25;
    st.duoStarY = 0.54;
    st.duoStarAppear = 1;
    st.duoStarScale = 1;
    st.duoStarRot = 0;
    st.duoTrail = [];
    st.duoFades = [];
    st.duoMissFx = [];
    st.duoLeftFlash = 0;
    st.duoRightFlash = 0;
    st.duoGuidePulse = 0;
    st.duoLastTap = null;
    st.duoRipples = [];
    st.duoMotes = [];
    clearFinaleState();

    if (steps.length === 0) {
      st.bunchPositions = [];
      st.notes = [];
      st.miniDots = [];
      st.pipeStepPositions = [];
      st.pipeBars = [];
      return;
    }

    let minPitch = 127;
    let maxPitch = 0;
    for (const s of steps) {
      for (const n of s.anchor.notes) {
        if (n.midi < minPitch) minPitch = n.midi;
        if (n.midi > maxPitch) maxPitch = n.midi;
      }
      for (const f of s.followers) {
        for (const n of f.notes) {
          if (n.midi < minPitch) minPitch = n.midi;
          if (n.midi > maxPitch) maxPitch = n.midi;
        }
      }
    }
    // Auto-detect song's high-C octave threshold so C5-based songs (Twinkle, Airplane, School Bell)
    // map C5 (72) to pad 0 ("도") and C6 (84) to pad 7 ("높은 도"), while C4-based songs map C4->pad 0 & C5->pad 7!
    st.highCThreshold = maxPitch >= 79 ? 84 : 72;

    // Exact full-piece vertical proportion (~54 semitones)
    const pitchSpan = Math.max(54, maxPitch - minPitch);
    const midPitch = (minPitch + maxPitch) / 2;
    const scaledMinPitch = midPitch - pitchSpan / 2;

    const cPerMs = 0.000175;
    const hasExplicit = steps.every((s) => typeof s.timeMs === "number");
    const t0 = hasExplicit ? (steps[0].timeMs ?? 0) : 0;

    const times: number[] = [];
    for (let i = 0; i < steps.length; i++) {
      if (hasExplicit) {
        times.push((steps[i].timeMs ?? 0) - t0);
      } else if (i === 0) {
        times.push(0);
      } else {
        const prev = steps[i - 1];
        const lastFol =
          prev.followers.length > 0
            ? prev.followers[prev.followers.length - 1].offsetMs + 180
            : 320;
        times.push(times[i - 1] + Math.max(260, lastFol));
      }
    }

    const isDirectSong = steps.every((s) => s.followers.length === 0);
    const bunchPositions: number[] = [];
    const notes: NoteVis[] = [];
    let accumWorldC = 0;

    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      if (i > 0) {
        const dt = Math.max(140, times[i] - times[i - 1]);
        let spacingMul = 1;
        if (isDirectSong) {
          if (dt >= 560) {
            // Exaggerate visual empty space after held/phrase-ending notes so measures read as clear visual clusters
            spacingMul = 2.35;
          } else if (dt >= 450 && step.pedalReset) {
            spacingMul = 1.35;
          } else if (dt < 280) {
            // Fast agile runs cluster slightly tighter so rapid passages feel visually grouped
            spacingMul = 0.9;
          }
        }
        accumWorldC += dt * cPerMs * spacingMul;
      }
      const worldC = accumWorldC;
      bunchPositions.push(worldC);

      const sortedAnchor = [...step.anchor.notes].sort((a, b) => a.midi - b.midi);
      sortedAnchor.forEach((n, idxInChord) => {
        const normY = 1 - (n.midi - scaledMinPitch) / pitchSpan;
        // Comfortable eye-level vertical band (28%..84%, main melody right around 50%..60%)
        const curY = 0.56 * normY + 0.28;
        notes.push({
          bunchIndex: i,
          curX: worldC,
          curY,
          midi: n.midi,
          velocity: n.velocity,
          durationMs: n.durationMs,
          holdUntilPedalReset: n.holdUntilPedalReset,
          sizeMul: 0.38 + Math.max(0, Math.min(1, n.velocity)) * 0.24,
          scaleMul: 1,
          bubbleScale: 0,
          alpha: 1,
          tintIndex: getPolyphonyTintIndex(idxInChord, sortedAnchor.length),
          isPlayed: false,
          playedAtMs: 0,
          sustainMs: n.midi <= 55 ? 850 : 480,
          releasingAtMs: 0,
          emitParticlesAllowed: false,
          isFollower: false,
          hasFollowers: step.followers.length > 0 && idxInChord === sortedAnchor.length - 1,
        });
      });

      step.followers.forEach((fol, fIdx) => {
        const fWorldC = worldC + fol.offsetMs * cPerMs;
        const sortedFol = [...fol.notes].sort((a, b) => a.midi - b.midi);
        sortedFol.forEach((n, idxInChord) => {
          const normY = 1 - (n.midi - scaledMinPitch) / pitchSpan;
          const curY = 0.56 * normY + 0.28;
          notes.push({
            bunchIndex: i,
            curX: fWorldC,
            curY,
            midi: n.midi,
            velocity: n.velocity,
            durationMs: n.durationMs,
            holdUntilPedalReset: n.holdUntilPedalReset,
            sizeMul: 0.32 + Math.max(0, Math.min(1, n.velocity)) * 0.18,
            scaleMul: 1,
            bubbleScale: 0,
            alpha: 0.94,
            tintIndex: getPolyphonyTintIndex(idxInChord, sortedFol.length),
            isPlayed: false,
            playedAtMs: 0,
            sustainMs: 420,
            releasingAtMs: 0,
            emitParticlesAllowed: false,
            isFollower: true,
            followerIndex: fIdx,
          });
        });
      });
    }

    st.bunchPositions = bunchPositions;
    st.notes = notes;

    // Build exact 1:1 Auto-Play millisecond timeline for Recital Bar ("pipes") theme
    // so manual play and Auto-Play scroll at the exact same constant musical speed
    const pipeStepPositions: number[] = [];
    const pipeBars: PipeBarVis[] = [];
    let accumPipeMs = 0;
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      if (i > 0) {
        const dt = Math.max(180, Math.min(2200, times[i] - times[i - 1]));
        accumPipeMs += dt;
      }
      pipeStepPositions.push(accumPipeMs);

      const anchorNotes = step.anchor.notes;
      const uniqueMidis = Array.from(new Set(anchorNotes.map((n) => n.midi))).sort((a, b) => a - b);
      const noteCount = Math.max(1, uniqueMidis.length);
      const lowMidi = uniqueMidis[0] ?? midPitch;
      const highMidi = uniqueMidis[uniqueMidis.length - 1] ?? midPitch;
      let maxVel = 0.65;
      let maxDurMs = 360;
      for (const n of anchorNotes) {
        if (n.velocity > maxVel) maxVel = n.velocity;
        if (n.durationMs > maxDurMs) maxDurMs = n.durationMs;
      }

      // Match Concert Hall ("연주장") Parliament tone & manner: deep ocean teal -> sea-glass -> sage -> champagne gold
      const PARLIAMENT_RECITAL_PALETTE: Array<[number, number, number]> = [
        [52, 118, 142],  // 0: deep midnight teal (bass)
        [58, 146, 152],  // 1: sea-glass cyan-teal
        [112, 168, 122], // 2: muted botanical sage
        [188, 184, 108], // 3: warm olive champagne
        [232, 210, 128], // 4: luminous concert champagne gold (melody)
      ];

      const getParliamentPitchRgb = (midiVal: number): [number, number, number] => {
        const t = Math.max(0, Math.min(1, (midiVal - scaledMinPitch) / Math.max(1, pitchSpan)));
        const fIdx = t * (PARLIAMENT_RECITAL_PALETTE.length - 1);
        const lo = Math.floor(fIdx);
        const hi = Math.min(PARLIAMENT_RECITAL_PALETTE.length - 1, lo + 1);
        const frac = fIdx - lo;
        const c0 = PARLIAMENT_RECITAL_PALETTE[lo];
        const c1 = PARLIAMENT_RECITAL_PALETTE[hi];
        return [
          Math.round(c0[0] + (c1[0] - c0[0]) * frac),
          Math.round(c0[1] + (c1[1] - c0[1]) * frac),
          Math.round(c0[2] + (c1[2] - c0[2]) * frac),
        ];
      };

      // Single note: subtle pitch-mapped Parliament tone; Chord: top-to-bottom melody gold -> sage/teal -> deep bass teal
      const segColors: Array<[number, number, number]> =
        noteCount === 1
          ? [getParliamentPitchRgb(highMidi)]
          : noteCount === 2
            ? [PARLIAMENT_RECITAL_PALETTE[4], PARLIAMENT_RECITAL_PALETTE[1]]
            : [
              PARLIAMENT_RECITAL_PALETTE[4],
              PARLIAMENT_RECITAL_PALETTE[2],
              PARLIAMENT_RECITAL_PALETTE[0],
            ];

      const normHigh = Math.max(0, Math.min(1, 1 - (highMidi - scaledMinPitch) / pitchSpan));
      const normLow = Math.max(0, Math.min(1, 1 - (lowMidi - scaledMinPitch) / pitchSpan));
      // Place Recital Bars comfortably in the mid-lower playing zone (40%..74%), well below the header & lyrics
      let comfortableY = 0.4 + normHigh * 0.34;
      let spanNorm = 0;
      let pearlCount = 0;

      if (noteCount >= 2) {
        const centerPitchNorm = normHigh * 0.58 + normLow * 0.42;
        comfortableY = 0.42 + centerPitchNorm * 0.32;
        const rawPitchSpread = Math.max(0, (highMidi - lowMidi) / Math.max(24, pitchSpan));
        const minChordSpan = noteCount === 2 ? 0.115 : noteCount === 3 ? 0.155 : 0.195;
        spanNorm = Math.min(0.25, Math.max(minChordSpan, 0.08 + rawPitchSpread * 0.24));
        pearlCount = Math.min(4, noteCount);
      }

      pipeBars.push({
        bunchIndex: i,
        posX: accumPipeMs,
        normY: comfortableY,
        noteCount,
        pearlCount,
        spanNorm,
        durationMs: maxDurMs,
        segColors,
        velocity: maxVel,
        tintIndex: 4,
        scaleMul: 1,
        alpha: 1,
        isPlayed: false,
      });
    }
    st.pipeStepPositions = pipeStepPositions;
    st.pipeBars = pipeBars;

    // Duo Stage assignment: chords (2+ unique anchor notes) -> Left, single notes -> Right (strictly one side per step)
    const duoSides: Array<"left" | "right"> = steps.map((s) => {
      const uniqueCount = new Set(s.anchor.notes.map((n) => n.midi)).size;
      return uniqueCount >= 2 ? "left" : "right";
    });
    st.duoSides = duoSides;
    st.duoFocus = duoSides[0] === "right" ? 1 : -1;
    st.duoLeftAmt = duoSides[0] === "right" ? 0 : 1;
    st.duoRightAmt = duoSides[0] === "right" ? 1 : 0;
    st.duoStarX = duoSides[0] === "right" ? 0.75 : 0.25;
    st.duoStarY = 0.54;

    // Build compact Mini-Score / Finale Panorama tapestry dots (0..1 normalized X & Y)
    const maxWorldC = Math.max(0.001, bunchPositions[bunchPositions.length - 1] ?? 1);
    const miniDots: MiniScoreDot[] = [];
    for (const nv of notes) {
      if (nv.isFollower) continue;
      const normPitchY = 1 - (nv.midi - scaledMinPitch) / pitchSpan;
      miniDots.push({
        bunchIndex: nv.bunchIndex,
        normX: Math.max(0, Math.min(1, nv.curX / maxWorldC)),
        normY: Math.max(0, Math.min(1, normPitchY)),
        tintIndex: nv.tintIndex,
        radius: nv.midi <= 55 ? 2.6 : 2.1,
      });
    }
    st.miniDots = miniDots;
  };

  useEffect(() => {
    if (initialSongId) {
      setSelectedSongId(initialSongId);
    }
  }, [initialSongId]);

  if (!engineRef.current) {
    engineRef.current = new BalladTouchEngine({
      onAnchorPlay: (step: MusicStep, index: number) => {
        if (playStartedAtRef.current === null) {
          playStartedAtRef.current = performance.now();
        }
        setCurrentStepIdx(index + 1);
        const st = perfRef.current;
        const nowPerf = performance.now();

        const currentTargetC = st.bunchPositions[index] ?? 0;
        let totalVel = 0;

        // 1) Exact Touch Pianist playTrigger: scale *= 3, bubbleScale = 0, emitParticlesAllowed = true
        // Also cleanly sweep any earlier unplayed follower orbs (bunchIndex < index) so nothing ever lingers!
        for (const nv of st.notes) {
          if (nv.isPlayed) continue;
          if (nv.bunchIndex === index && !nv.isFollower) {
            nv.isPlayed = true;
            nv.playedAtMs = nowPerf;
            nv.bubbleScale = 0;
            nv.scaleMul *= 3;
            nv.emitParticlesAllowed = true;
            totalVel += nv.velocity * 127;
          } else if (nv.bunchIndex < index) {
            nv.isPlayed = true;
            nv.playedAtMs = nowPerf;
            nv.bubbleScale = 0;
            nv.scaleMul *= 2.0;
            nv.emitParticlesAllowed = true;
          }
        }

        // 2) Exact Touch Pianist pressTrigger: subtle proximity bubbleScale on upcoming notes
        const clampedVel = Math.min(Math.max(0, totalVel), 500) / 500;
        for (const nv of st.notes) {
          if (!nv.isPlayed && nv.bunchIndex > index) {
            const distC = nv.curX - currentTargetC;
            if (distC >= 0 && distC < 1.0) {
              const k = Math.max(0, Math.min(1, 1 - distC));
              nv.bubbleScale += clampedVel * Math.pow(k, 4) * 0.25;
            }
          }
        }

        // 3) Advance camera target
        const nextIdx = Math.min(st.bunchPositions.length, index + 1);
        st.nextTargetBunchIndex = nextIdx;

        const nextStep = engineRef.current?.getStepAt?.(nextIdx);
        const exactIntervalMs =
          typeof step.timeMs === "number" && typeof nextStep?.timeMs === "number"
            ? nextStep.timeMs - step.timeMs
            : step.followers.length > 0
              ? step.followers[step.followers.length - 1].offsetMs + 215
              : 0;

        st.lastTriggerPerf = nowPerf;
        st.expectedNextIntervalMs = exactIntervalMs > 0 ? exactIntervalMs : 420;
        // Tactile DJ turntable push + reactive radial EQ spectrum burst + stylus ripple!
        st.vinylBoost = Math.min(0.0014, st.vinylBoost + 0.00052);
        st.vinylGlow = 1;
        for (const n of step.anchor.notes) {
          if (n.midi >= 0 && n.midi < 128) {
            st.pianoKeyGlow[n.midi] = 1;
          }
          const normPitch = Math.max(0, Math.min(1, (n.midi - 36) / 52));
          const centerBar = Math.floor(normPitch * 47);
          const energy = Math.min(1, 0.45 + n.velocity * 0.65);
          for (let offset = -2; offset <= 2; offset += 1) {
            const idxBar = (centerBar + offset + 48) % 48;
            const falloff = 1 - Math.abs(offset) * 0.28;
            st.djEqBars[idxBar] = Math.max(st.djEqBars[idxBar], energy * falloff);
          }
        }
        st.djRipples.push({
          r: 6,
          maxR: 150 + Math.min(100, totalVel * 0.2),
          alpha: 0.78,
          color: step.pedalReset ? "245, 198, 108" : "92, 212, 224",
        });
        if (st.djRipples.length > 10) st.djRipples.shift();

        // Launchpad 2x4 Solfege Pad Rule (도 레 미 파 / 솔 라 시 도):
        // Maps the leading melody note directly to its real solfege pad & harmonious color!
        const topNote = step.anchor.notes.reduce(
          (best, cur) => (cur.midi > best.midi ? cur : best),
          step.anchor.notes[0],
        );
        if (topNote) {
          const sp = midiToSolfegePad(topNote.midi, st.highCThreshold);
          const row = Math.floor(sp.padIdx / 4);
          const col = sp.padIdx % 4;
          st.padGlow[sp.padIdx] = 1;
          st.padPress[sp.padIdx] = 1;
          st.padColor[sp.padIdx] = sp.rgb;
        }
        let maxLeft = 0;
        let maxRight = 0;
        for (const n of step.anchor.notes) {
          if (n.midi < 60) maxLeft = Math.max(maxLeft, n.velocity);
          else maxRight = Math.max(maxRight, n.velocity);
        }
        st.vuLeft = Math.min(1, Math.max(st.vuLeft, 0.35 + (maxLeft || 0.5) * 0.65));
        st.vuRight = Math.min(1, Math.max(st.vuRight, 0.35 + (maxRight || 0.5) * 0.65));

        // Concert Pipes rich feedback triggers (stage chandelier swell + floor soundwave ripple + rising embers)
        st.pipeStageGlow = Math.min(1, st.pipeStageGlow + 0.34 + Math.min(0.45, totalVel / 420));
        const wNow = window.innerWidth || 1280;
        const hNow = window.innerHeight || 768;
        const playXNow = 0.25 * wNow;
        const chordRgb = step.pedalReset ? "244, 206, 128" : "126, 224, 212";
        st.pipeRipples.push({
          x: playXNow,
          rx: 18,
          maxRx: 170 + Math.min(160, totalVel * 0.42),
          alpha: 0.88,
          rgb: chordRgb,
        });
        if (st.pipeRipples.length > 10) st.pipeRipples.shift();

        const playedBars = st.notes.filter((nv) => nv.bunchIndex === index && !nv.isFollower);
        for (const nv of playedBars) {
          const [cr, cg, cb] = PARLIAMENT_NOTES[nv.tintIndex];
          const sparkRgb = `${Math.min(248, cr + 55)}, ${Math.min(238, cg + 52)}, ${Math.min(210, cb + 38)}`;
          const barY = (0.14 + (nv.curY - 0.14) * 0.78) * hNow;
          const sparkCount = Math.min(6, Math.max(3, Math.round(3 + nv.velocity * 3)));
          for (let s = 0; s < sparkCount; s += 1) {
            if (st.pipeSparks.length >= 90) st.pipeSparks.shift();
            st.pipeSparks.push({
              x: playXNow + (Math.random() - 0.5) * 26,
              y: barY + (Math.random() - 0.5) * 44,
              vx: (Math.random() - 0.5) * 0.04,
              vy: -(0.055 + Math.random() * 0.095),
              size: 1.8 + Math.random() * 2.8,
              alpha: 0.82 + Math.random() * 0.18,
              rgb: Math.random() < 0.45 ? "246, 222, 160" : sparkRgb,
            });
          }
        }

        for (const pb of st.pipeBars) {
          if (!pb.isPlayed && pb.bunchIndex <= index) {
            pb.isPlayed = true;
            pb.scaleMul = 2.5;
            if (pb.bunchIndex === index) {
              st.pipeTargetNormY = pb.normY;
            }
          }
        }

        // Duo Stage ("듀오 스테이지"): Concert Hall orbs handle their own play/decay; just reset miss pulse
        {
          const expectedSide: "left" | "right" =
            duoSidesRef.current[index] ?? "right";
          const tap = st.duoLastTap;
          st.duoLastTap = null;
          const actualSide: "left" | "right" = tap ? tap.side : expectedSide;
          const isGuidedHit = actualSide === expectedSide;

          if (isGuidedHit) {
            if (actualSide === "left") st.duoLeftFlash = 1;
            else st.duoRightFlash = 1;
            st.duoGuidePulse = 0;
            st.duoStarAppear = 0;
          } else {
            st.duoGuidePulse = 1;
          }
          st.duoRipples = [];
          st.duoMotes = [];
          st.duoFades = [];
        }
        if (
          !isAutoPlayingRef.current &&
          typeof navigator !== "undefined" &&
          typeof navigator.vibrate === "function"
        ) {
          navigator.vibrate(step.anchor.notes.length >= 2 ? 14 : 8);
        }

        // Exact same smooth elastic camera across Concert Hall, Turntable, and Recital Bar (zero screen teleport!)
        st.pipeGlideActive = false;
        // Only engage followerAutoCam for genuinely long accompaniment passages (offset >= 240ms & interval >= 520ms).
        // Micro chord-strum rolls in Jazz songs (16~140ms followers) stay on the responsive elastic camera!
        const maxFollowerOffsetMs =
          step.followers.length > 0
            ? step.followers[step.followers.length - 1].offsetMs
            : 0;
        if (
          maxFollowerOffsetMs >= 240 &&
          exactIntervalMs >= 520 &&
          nextIdx < st.bunchPositions.length
        ) {
          st.followerAutoCam = true;
          st.followerStartCam = st.camAtPixel;
          st.followerTargetCam = st.bunchPositions[nextIdx];
          st.followerStartPerf = nowPerf;
          const reactionLeadMs = 150;
          st.followerDurMs = Math.max(240, exactIntervalMs - reactionLeadMs);
        } else if (
          nextIdx < st.bunchPositions.length &&
          exactIntervalMs >= 560
        ) {
          // Breathing Glide across the wide phrase-ending empty space so the player naturally
          // rests while the empty night sky passes until the next measure's first orb arrives
          st.followerAutoCam = true;
          st.followerStartCam = st.camAtPixel;
          st.followerTargetCam = st.bunchPositions[nextIdx];
          st.followerStartPerf = nowPerf;
          st.followerDurMs = Math.min(760, Math.max(320, Math.round(exactIntervalMs * 0.82)));
        } else {
          st.followerAutoCam = false;
        }
      },
      onComplete: () => {
        stopAutoPlay();
        const st = perfRef.current;
        if (st.isCompleted) return;
        const nowPerf = performance.now();
        st.isCompleted = true;
        st.completedAtPerf = nowPerf;
        st.nextTargetBunchIndex = st.bunchPositions.length;

        const elapsedSec =
          playStartedAtRef.current !== null ? (nowPerf - playStartedAtRef.current) / 1000 : 0;
        setFinaleStats({
          elapsedSec,
          steps: st.bunchPositions.length,
        });
        setIsCompleted(true);
        setShowFinaleCard(false);
        engineRef.current?.playApplause(1.15);

        // 1.5s safety lock so lingering touches never accidentally dismiss the finale
        if (finaleTimerRef.current !== null) window.clearTimeout(finaleTimerRef.current);
        finaleTimerRef.current = window.setTimeout(() => {
          setShowFinaleCard(true);
        }, 1500);

        // If currently recording, capture 3.5s of the finale spotlight + applause, then finish cleanly
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
          if (recordAutoStopTimerRef.current !== null) {
            window.clearTimeout(recordAutoStopTimerRef.current);
          }
          recordAutoStopTimerRef.current = window.setTimeout(() => {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
              mediaRecorderRef.current.stop();
            }
          }, 3500);
        }
      },
      onFollowerPlay: (stepIndex, fIdx) => {
        const st = perfRef.current;
        for (const nv of st.notes) {
          if (
            nv.bunchIndex === stepIndex &&
            nv.isFollower &&
            nv.followerIndex === fIdx &&
            !nv.isPlayed
          ) {
            nv.isPlayed = true;
            nv.bubbleScale = 0;
            nv.scaleMul *= 2.6;
            nv.emitParticlesAllowed = true;
            if (nv.midi >= 0 && nv.midi < 128) {
              st.pianoKeyGlow[nv.midi] = Math.max(st.pianoKeyGlow[nv.midi], 0.82);
              st.pianoKeyColor[nv.midi] = "122, 212, 236";
            }
          }
        }
      },
    });
  }

  useEffect(() => {
    void engineRef.current?.prefetchSalamanderSamples(undefined, (loaded, total) => {
      setSampleProgress({ loaded, total });
    });
  }, []);

  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.setSoundMode(soundMode);
    if (soundMode !== "piano") {
      setInstrumentLoading(true);
      void eng.loadInstrumentSamples(soundMode).finally(() => {
        setInstrumentLoading(false);
      });
    } else {
      setInstrumentLoading(false);
    }
  }, [soundMode]);

  useEffect(() => {
    if (selectedSongId === "custom") return;
    stopAutoPlay();

    const builtin = BUILTIN_SONGS.find((s) => s.id === selectedSongId);
    if (builtin) {
      const nextPayload = builtin.payload;
      const isRhythmic = RHYTHMIC_DIRECT_SONG_IDS.has(selectedSongId);
      isRhythmicSongRef.current = isRhythmic;
      setPayload(nextPayload);
      setCustomTitle(null);
      setCurrentStepIdx(0);
      rebuildVisualScore(nextPayload);
      engineRef.current?.loadPayload(nextPayload, {
        loop: false,
        smartRhythmCushion: smartRhythmEnabled && isRhythmic,
      });
      return;
    }
    isRhythmicSongRef.current = false;

    if (selectedSongId.startsWith("job:")) {
      const jobId = selectedSongId.slice(4);
      let cancelled = false;
      setLoadingSong(true);
      fetch(
        `/api/jobs/${encodeURIComponent(jobId)}/steps?profile=${profile}&granularity=${granularity}`,
      )
        .then((r) => {
          if (!r.ok) throw new Error("Failed to load steps");
          return r.json();
        })
        .then((data: BalladStepsPayload) => {
          if (cancelled) return;
          setPayload(data);
          setCustomTitle(null);
          setCurrentStepIdx(0);
          rebuildVisualScore(data);
          engineRef.current?.loadPayload(data, { loop: false });
        })
        .catch(() => {
          if (!cancelled) {
            setPayload(BUILTIN_SONGS[0].payload);
            rebuildVisualScore(BUILTIN_SONGS[0].payload);
            engineRef.current?.loadPayload(BUILTIN_SONGS[0].payload, { loop: false });
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingSong(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [selectedSongId, profile, granularity]);

  useEffect(() => {
    engineRef.current?.setSmartRhythmCushion(
      smartRhythmEnabled && RHYTHMIC_DIRECT_SONG_IDS.has(selectedSongId),
    );
  }, [smartRhythmEnabled, selectedSongId]);

  useEffect(() => {
    engineRef.current?.updateGuard({ cooldownMs, edgeSafeZonePx });
    if (visualTheme === "pipes") {
      const st = perfRef.current;
      const safeIdx = Math.min(
        Math.max(0, st.bunchPositions.length - 1),
        st.nextTargetBunchIndex,
      );
      st.pipeCamPos = st.bunchPositions[safeIdx] ?? st.camAtPixel;
      st.pipeGlideActive = false;
    }
  }, [cooldownMs, edgeSafeZonePx, visualTheme]);

  // 전역 포인터 해제 감지 (화면 밖으로 미끄러지거나 포커스를 잃어도 단일 터치 잠금이 걸리지 않도록 보호)
  useEffect(() => {
    const onGlobalPointerRelease = (e: PointerEvent) => {
      engineRef.current?.handlePointerUp(e.pointerId);
    };
    const onWindowBlur = () => {
      engineRef.current?.clearActivePointers();
    };
    const onVisibilityChange = () => {
      if (document.hidden) engineRef.current?.clearActivePointers();
    };
    window.addEventListener("pointerup", onGlobalPointerRelease, { passive: true });
    window.addEventListener("pointercancel", onGlobalPointerRelease, { passive: true });
    window.addEventListener("blur", onWindowBlur);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pointerup", onGlobalPointerRelease);
      window.removeEventListener("pointercancel", onGlobalPointerRelease);
      window.removeEventListener("blur", onWindowBlur);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    return () => {
      stopAutoPlay();
      if (finaleTimerRef.current !== null) window.clearTimeout(finaleTimerRef.current);
      if (duoChordGraceTimerRef.current !== null) window.clearTimeout(duoChordGraceTimerRef.current);
      engineRef.current?.stopAll(80);
    };
  }, []);

  // Any non-modifier key plays next note; disabled during completion finale
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (perfRef.current.isCompleted) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (["Shift", "Control", "Alt", "Meta", "Tab", "Escape", "CapsLock"].includes(e.key)) {
        return;
      }
      e.preventDefault();
      if (isAutoPlaying) stopAutoPlay();
      if (audioReady) {
        engineRef.current?.triggerNextStep();
      } else {
        void ensureAudioReady().then(() => {
          engineRef.current?.triggerNextStep();
        });
      }
    };
    const onKeyUp = () => {
      for (const nv of perfRef.current.notes) {
        if (nv.isPlayed && nv.emitParticlesAllowed && !nv.holdUntilPedalReset && nv.durationMs <= 350) {
          nv.emitParticlesAllowed = false;
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [isAutoPlaying, audioReady]);

  // Exact 1:1 Touch Pianist Engine Render Loop
  useEffect(() => {
    // Pre-bake sprites once
    if (!noteSpritesRef.current) {
      noteSpritesRef.current = PARLIAMENT_NOTES.map((rgb) => createCircleSprite(rgb, "note"));
      bokehLoSpritesRef.current = [
        createCircleSprite(PARLIAMENT_NOTES[0], "blurlo"),
        createCircleSprite(PARLIAMENT_NOTES[1], "blurlo"),
      ];
      bokehHiSpritesRef.current = [
        createCircleSprite(PARLIAMENT_NOTES[0], "blurhi"),
        createCircleSprite(PARLIAMENT_NOTES[1], "blurhi"),
      ];
    }

    let rafId = 0;
    const expDenom = 1 - Math.exp(-1.5);
    const perlin = perlinRef.current;

    // Precompute smoothed local phrase tempo (average dtMs over a 4-step window)
    // so concert-hall background lighting shifts smoothly between slow / steady / fast sections
    const rawStepDts: number[] = payload.steps.map((s, i) => {
      const next = payload.steps[i + 1];
      if (typeof s.timeMs === "number" && typeof next?.timeMs === "number") {
        return Math.max(140, Math.min(1600, next.timeMs - s.timeMs));
      }
      return 420;
    });
    const localTempoMs: number[] = rawStepDts.map((_, i) => {
      const end = Math.min(rawStepDts.length, i + 4);
      let sum = 0;
      for (let k = i; k < end; k += 1) sum += rawStepDts[k];
      return sum / Math.max(1, end - i);
    });
    let fastMood = 0;
    let slowMood = 0;
    let smoothPipeZoneW = 46;

    // Exact Touch Pianist single warpX formula (no c < 0 branch!)
    const warpX = (worldC: number, camC: number, w: number): number => {
      const c = worldC - camC;
      return 0.25 * w + w * ((1 - Math.exp(-1.5 * c)) / expDenom);
    };

    const render = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(render);
        return;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        bgCanvasRef.current = generateTouchPianistBg(w, h);
        initBgBokeh(w, h);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const st = perfRef.current;
      const rawDt = st.lastFrameTime > 0 ? now - st.lastFrameTime : 16;
      const dt = rawDt > 500 || rawDt <= 0 ? 16 : rawDt;
      st.lastFrameTime = now;

      // 1) Camera integration: exact 1ms loop, k = 0.00228/ms
      const prevCam = st.camAtPixel;
      const safeTargetIdx = Math.min(
        Math.max(0, st.bunchPositions.length - 1),
        st.nextTargetBunchIndex,
      );
      const targetCam = st.bunchPositions[safeTargetIdx] ?? 0;

      if (st.followerAutoCam) {
        const u = Math.max(
          0,
          Math.min(1, (now - st.followerStartPerf) / Math.max(1, st.followerDurMs)),
        );
        st.camAtPixel = st.followerStartCam + (st.followerTargetCam - st.followerStartCam) * u;
        if (u >= 1) st.followerAutoCam = false;
      } else {
        // Adapt elastic camera stiffness across all brisk & fast passages (< 460ms) so visuals stay locked to fast fingers
        const fastBoost =
          st.expectedNextIntervalMs > 0 && st.expectedNextIntervalMs < 460
            ? Math.max(0, Math.min(1, (460 - st.expectedNextIntervalMs) / 280))
            : 0;
        const camK = 0.00228 + fastBoost * 0.0062;
        const stepsMs = Math.floor(dt);
        for (let ms = 0; ms < stepsMs; ms++) {
          st.camAtPixel += camK * (targetCam - st.camAtPixel);
        }
      }

      // Recital Bar ultra-responsive smooth camera (in worldC units):
      // Keeps bars squarely centered inside the 56px Touch Zone even during rapid Allegro runs (e.g. Clair de Lune)
      const pipeGoalCam = st.followerAutoCam ? st.camAtPixel : targetCam;
      const pipeK = st.followerAutoCam ? 0.022 : 0.016;
      st.pipeCamPos += (pipeGoalCam - st.pipeCamPos) * (1 - Math.exp(-pipeK * dt));
      const warpSlope = 1.5 / expDenom; // ~1.931x screen-pixel derivative at hitX (c = 0)
      const camDeltaPx = (st.camAtPixel - prevCam) * w * warpSlope;

      // 2) Draw background: either Concert Hall (default) or Midnight Vinyl DJ Turntable
      const total = Math.max(1, st.bunchPositions.length);
      const progressRatio = Math.min(1, st.nextTargetBunchIndex / total);
      const finaleExpand = st.isCompleted
        ? 1 - Math.pow(1 - Math.min(1, (now - st.completedAtPerf) / 1400), 3)
        : 0;

      const currentTheme = visualThemeRef.current;
      const isVinylTheme = currentTheme === "vinyl";
      const isPipesTheme = currentTheme === "pipes";
      const isDuoTheme = currentTheme === "duo";
      const isConcertTheme = currentTheme === "concert";

      if (isVinylTheme) {
        // Midnight Vinyl Lounge Obsidian-Plum Backdrop
        const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.55, 20, w * 0.5, h * 0.55, Math.max(w, h) * 0.78);
        bgGrad.addColorStop(0, "#191124");
        bgGrad.addColorStop(0.55, "#0d0814");
        bgGrad.addColorStop(1, "#050408");
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Update smooth DJ platter rotation (calm idle coast + tactile push on each touch)
        const baseSpin = st.isCompleted ? 0.00008 : 0.00028;
        st.vinylAngle = (st.vinylAngle + (baseSpin + st.vinylBoost) * dt) % (Math.PI * 2);
        st.vinylBoost *= Math.pow(0.955, dt * 0.0625);
        st.vinylGlow *= Math.pow(0.94, dt * 0.0625);

        if (!vinylSpriteRef.current) {
          vinylSpriteRef.current = generateVinylPlatterSprite(768);
        }

        const hasTopLyrics = Boolean(
          stageOverlayRef.current.activeAmazingGraceLyric && !st.isCompleted,
        );
        const topSafe = hasTopLyrics ? 174 : 118;
        const bottomSafe = 96;
        const availH = Math.max(240, h - topSafe - bottomSafe);
        const platterR = Math.min(w * 0.35, availH * 0.38);
        const cx = w * 0.5;
        const cy = topSafe + availH * 0.5;

        // Warm ambient lounge halo behind the turntable (pulses softly with each touch)
        const rimAlpha = 0.14 + st.vinylGlow * 0.16;
        const platterHalo = ctx.createRadialGradient(cx, cy, platterR * 0.72, cx, cy, platterR * 1.38);
        platterHalo.addColorStop(0, `rgba(216, 168, 86, ${rimAlpha})`);
        platterHalo.addColorStop(0.55, `rgba(128, 64, 152, ${rimAlpha * 0.55})`);
        platterHalo.addColorStop(1, "rgba(5, 4, 8, 0)");
        ctx.fillStyle = platterHalo;
        ctx.beginPath();
        ctx.arc(cx, cy, platterR * 1.38, 0, Math.PI * 2);
        ctx.fill();

        // Spinning Vinyl Platter + Rotating Center Song Label
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(st.vinylAngle);
        ctx.drawImage(vinylSpriteRef.current, -platterR, -platterR, platterR * 2, platterR * 2);

        // Print crisp, ellipsis-safe song title & composer inside the rotating amber record label
        const rawTitle = stageOverlayRef.current.activeSongMeta.title;
        const rawComp = stageOverlayRef.current.activeSongMeta.composer;
        const trimLabel = (s: string, maxChars: number) =>
          s.length > maxChars ? `${s.slice(0, maxChars - 1)}…` : s;
        ctx.beginPath();
        ctx.arc(0, 0, platterR * 0.29, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = "rgba(22, 12, 5, 0.90)";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `600 ${Math.max(8, Math.round(platterR * 0.042))}px "Cormorant Garamond", "Gowun Batang", Georgia, serif`;
        ctx.fillText(trimLabel(rawComp, 16), 0, -platterR * 0.14);
        ctx.font = `700 ${Math.max(9, Math.round(platterR * 0.048))}px "Cormorant Garamond", "Gowun Batang", Georgia, serif`;
        ctx.fillText(trimLabel(rawTitle, 14), 0, platterR * 0.14);
        ctx.restore();

        // Non-rotating satin specular light wedges (gives authentic glossy vinyl sheen!)
        ctx.save();
        ctx.translate(cx, cy);
        for (const sheenAngle of [-0.62, Math.PI - 0.62]) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, platterR * 0.91, sheenAngle - 0.16, sheenAngle + 0.16);
          ctx.closePath();
          ctx.fillStyle = "rgba(255, 245, 225, 0.042)";
          ctx.fill();
        }
        ctx.restore();

        // 48-bar Reactive Radial DJ EQ Spectrum Ring wrapping the vinyl platter
        const eqDecay = Math.pow(0.91, dt * 0.0625);
        const barCount = st.djEqBars.length;
        ctx.save();
        ctx.translate(cx, cy);
        for (let b = 0; b < barCount; b += 1) {
          st.djEqBars[b] *= eqDecay;
          const level = st.djEqBars[b];
          const baseLen = 6 + (st.isCompleted ? 10 * (0.5 + 0.5 * Math.sin(now * 0.004 + b * 0.4)) : 0);
          const barLen = baseLen + level * (platterR * 0.26);
          const ang = (b / barCount) * Math.PI * 2 - Math.PI * 0.5;
          const rIn = platterR * 1.03;
          const rOut = rIn + barLen;
          // Sleek midnight club gradient: warm gold -> rose -> cyan around the ring
          const hueRatio = b / barCount;
          const rgb =
            hueRatio < 0.35
              ? "236, 186, 98"
              : hueRatio < 0.68
                ? "218, 108, 148"
                : "86, 206, 222";
          ctx.strokeStyle = `rgba(${rgb}, ${0.26 + level * 0.68})`;
          ctx.lineWidth = Math.max(2.4, platterR * 0.015);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * rIn, Math.sin(ang) * rIn);
          ctx.lineTo(Math.cos(ang) * rOut, Math.sin(ang) * rOut);
          ctx.stroke();
        }
        ctx.restore();

        // Luminous Spinning Groove Arcs directly ON the vinyl LP (approaching the Tonearm Stylus!)
        // Zero floating orbs — notes are etched as glowing arcs riding the record grooves right into the needle!
        const pivotX = cx + platterR * 1.04;
        const pivotY = cy - platterR * 0.54;
        const armLen = platterR * 1.02;
        const armAngle = st.isCompleted ? 1.82 : 2.02 + progressRatio * 0.34;
        const tipX = pivotX + Math.cos(armAngle) * armLen;
        const tipY = pivotY + Math.sin(armAngle) * armLen;
        const stylusHitAngle = Math.atan2(tipY - cy, tipX - cx);

        if (!st.isCompleted) {
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          ctx.translate(cx, cy);
          for (const nv of st.notes) {
            if (nv.isPlayed || nv.isFollower) continue;
            const cDist = nv.curX - st.camAtPixel;
            if (cDist < -0.04 || cDist > 0.72) continue;
            // Upcoming notes approach counter-clockwise -> clockwise into stylusHitAngle
            const noteAngle = stylusHitAngle - cDist * 4.2;
            // Pitch maps to groove radius (low bass near outer rim, high melody near inner label)
            const normPitch = Math.max(0, Math.min(1, (nv.curY - 0.28) / 0.56));
            const grooveR = platterR * (0.37 + normPitch * 0.50);
            const proximity = Math.max(0, 1 - Math.abs(cDist) / 0.72);
            const arcSpan = 0.09 + nv.velocity * 0.09;
            const [cr, cg, cb] = PARLIAMENT_NOTES[nv.tintIndex];
            const isNext = nv.bunchIndex === st.nextTargetBunchIndex;

            ctx.strokeStyle = isNext
              ? `rgba(246, 214, 138, ${0.55 + proximity * 0.42})`
              : `rgba(${Math.min(255, cr + 55)}, ${Math.min(255, cg + 55)}, ${Math.min(255, cb + 55)}, ${0.22 + proximity * 0.58})`;
            ctx.lineWidth = isNext ? 5.2 : 3.2;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.arc(0, 0, grooveR, noteAngle - arcSpan * 0.5, noteAngle + arcSpan * 0.5);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Expanding Soundwave Ripples radiating from the Tonearm Stylus Tip on every tap!
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        for (let i = st.djRipples.length - 1; i >= 0; i -= 1) {
          const rp = st.djRipples[i];
          rp.r += dt * 0.24;
          rp.alpha *= Math.pow(0.93, dt * 0.0625);
          if (rp.alpha < 0.02 || rp.r > rp.maxR) {
            st.djRipples.splice(i, 1);
            continue;
          }
          ctx.strokeStyle = `rgba(${rp.color}, ${rp.alpha})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(tipX, tipY, rp.r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();

        // Sleek Metallic Tonearm
        ctx.save();
        // Tonearm base mount
        ctx.fillStyle = "#222731";
        ctx.beginPath();
        ctx.arc(pivotX, pivotY, Math.max(14, platterR * 0.075), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(216, 192, 138, 0.35)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Metallic arm tube
        ctx.strokeStyle = "rgba(214, 220, 230, 0.78)";
        ctx.lineWidth = Math.max(3, platterR * 0.014);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(pivotX, pivotY);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();

        // Headshell & glowing amber stylus contact spark
        ctx.fillStyle = "#181c24";
        ctx.beginPath();
        ctx.arc(tipX, tipY, Math.max(5.5, platterR * 0.025), 0, Math.PI * 2);
        ctx.fill();
        const sparkR = Math.max(10, platterR * (0.045 + st.vinylGlow * 0.065));
        const sparkGrad = ctx.createRadialGradient(tipX, tipY, 1, tipX, tipY, sparkR);
        sparkGrad.addColorStop(0, `rgba(255, 224, 150, ${0.75 + st.vinylGlow * 0.25})`);
        sparkGrad.addColorStop(1, "rgba(245, 190, 95, 0)");
        ctx.fillStyle = sparkGrad;
        ctx.beginPath();
        ctx.arc(tipX, tipY, sparkR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Bottom DJ Waveform Deck Scrub Bar (replaces Concert Mini-Score in DJ mode!)
        if (!st.isCompleted && st.miniDots.length > 0) {
          const marginX = w * 0.14;
          const barAreaW = w - marginX * 2;
          const barCenterY = h - 50;
          const buckets = 84;
          const bucketHeights = new Array<number>(buckets).fill(0.18);
          for (const d of st.miniDots) {
            const bi = Math.min(buckets - 1, Math.floor(d.normX * buckets));
            bucketHeights[bi] = Math.min(1, bucketHeights[bi] + 0.22);
          }
          const slotW = barAreaW / buckets;
          ctx.save();
          for (let i = 0; i < buckets; i += 1) {
            const played = i / buckets <= progressRatio;
            const bh = 6 + bucketHeights[i] * 24;
            const bx = marginX + i * slotW + slotW * 0.2;
            const bw = Math.max(2, slotW * 0.56);
            ctx.fillStyle = played
              ? "rgba(236, 186, 98, 0.85)"
              : "rgba(128, 108, 156, 0.30)";
            ctx.fillRect(bx, barCenterY - bh * 0.5, bw, bh);
          }
          ctx.restore();
        }
      } else if (isDuoTheme) {
        // --- DUO STAGE BACKDROP: Same Serene Concert-Hall Night Sky + Subtle Flowing Starlight Wash ---
        const nextExpectedSide: "left" | "right" =
          duoSidesRef.current[st.nextTargetBunchIndex] ?? "right";
        const targetLeft = st.isCompleted ? 0.5 : nextExpectedSide === "left" ? 1 : 0;
        const targetRight = st.isCompleted ? 0.5 : nextExpectedSide === "right" ? 1 : 0;
        const amtLerp = 1 - Math.exp(-dt * 0.0085);
        st.duoLeftAmt += (targetLeft - st.duoLeftAmt) * amtLerp;
        st.duoRightAmt += (targetRight - st.duoRightAmt) * amtLerp;
        st.duoLeftFlash *= Math.pow(0.915, dt * 0.0625);
        st.duoRightFlash *= Math.pow(0.915, dt * 0.0625);
        st.duoGuidePulse *= Math.pow(0.935, dt * 0.0625);

        if (bgCanvasRef.current) {
          ctx.drawImage(bgCanvasRef.current, 0, 0, w, h);
        } else {
          ctx.fillStyle = "#04080a";
          ctx.fillRect(0, 0, w, h);
        }

        // Whisper-quiet center stage hairline so Left/Right halves feel subtly framed
        if (!st.isCompleted) {
          const divTop = w < 640 ? 128 : 92;
          const divBot = h - 84;
          const divGrad = ctx.createLinearGradient(w * 0.5, divTop, w * 0.5, divBot);
          divGrad.addColorStop(0, "rgba(216, 192, 138, 0)");
          divGrad.addColorStop(0.25, "rgba(216, 192, 138, 0.10)");
          divGrad.addColorStop(0.5, "rgba(216, 192, 138, 0.14)");
          divGrad.addColorStop(0.75, "rgba(216, 192, 138, 0.10)");
          divGrad.addColorStop(1, "rgba(216, 192, 138, 0)");
          ctx.fillStyle = divGrad;
          ctx.fillRect(w * 0.5 - 0.5, divTop, 1, Math.max(40, divBot - divTop));
        }
      } else if (bgCanvasRef.current) {
        ctx.drawImage(bgCanvasRef.current, 0, 0, w, h);
      } else {
        ctx.fillStyle = "#04080a";
        ctx.fillRect(0, 0, w, h);
      }

      // 2.5) Concert-Hall Dynamic Stage Lighting by Phrase Tempo (Fast = Warm Amber/Rose, Steady = Original Teal, Slow = Deep Indigo)

      const curTempo = localTempoMs[safeTargetIdx] ?? 400;
      const nextZone: "slow" | "steady" | "fast" =
        curTempo < 325 ? "fast" : curTempo >= 460 ? "slow" : "steady";
      if (nextZone !== tempoZoneRef.current) {
        tempoZoneRef.current = nextZone;
        setTempoZone(nextZone);
      }

      const targetFast = !st.isCompleted && nextZone === "fast" ? 1 : 0;
      const targetSlow = !st.isCompleted && nextZone === "slow" ? 1 : 0;
      const moodLerp = 1 - Math.exp(-dt * 0.0045);
      fastMood += (targetFast - fastMood) * moodLerp;
      slowMood += (targetSlow - slowMood) * moodLerp;

      if (fastMood > 0.01) {
        // Rich, unmistakable warm concert-hall amber/terracotta lighting (eye-safe dark velvet tone)
        ctx.fillStyle = `rgba(54, 18, 16, ${0.46 * fastMood})`;
        ctx.fillRect(0, 0, w, h);
        const fastGrad = ctx.createRadialGradient(
          w * 0.5,
          h * 0.5,
          20,
          w * 0.5,
          h * 0.5,
          Math.max(w, h) * 0.72,
        );
        fastGrad.addColorStop(0, `rgba(204, 82, 48, ${0.44 * fastMood})`);
        fastGrad.addColorStop(0.5, `rgba(218, 140, 48, ${0.26 * fastMood})`);
        fastGrad.addColorStop(1, "rgba(24, 8, 8, 0)");
        ctx.fillStyle = fastGrad;
        ctx.fillRect(0, 0, w, h);
      }

      if (slowMood > 0.01) {
        // Rich, serene midnight indigo/royal blue lighting (calm twilight hush)
        ctx.fillStyle = `rgba(10, 16, 46, ${0.46 * slowMood})`;
        ctx.fillRect(0, 0, w, h);
        const slowGrad = ctx.createRadialGradient(
          w * 0.5,
          h * 0.45,
          20,
          w * 0.5,
          h * 0.45,
          Math.max(w, h) * 0.76,
        );
        slowGrad.addColorStop(0, `rgba(42, 68, 152, ${0.46 * slowMood})`);
        slowGrad.addColorStop(0.55, `rgba(22, 36, 94, ${0.28 * slowMood})`);
        slowGrad.addColorStop(1, "rgba(6, 10, 28, 0)");
        ctx.fillStyle = slowGrad;
        ctx.fillRect(0, 0, w, h);
      }

      if (progressRatio > 0.05 && fastMood < 0.5) {
        const warmAlpha = progressRatio * 0.055 * (1 - finaleExpand * 0.5) * (1 - fastMood);
        const dawnGrad = ctx.createRadialGradient(
          w * 0.5,
          h * 0.85,
          20,
          w * 0.5,
          h * 0.85,
          Math.max(w, h) * 0.65,
        );
        dawnGrad.addColorStop(0, `rgba(202, 189, 71, ${warmAlpha})`);
        dawnGrad.addColorStop(0.55, `rgba(32, 118, 134, ${warmAlpha * 0.6})`);
        dawnGrad.addColorStop(1, "rgba(4, 8, 10, 0)");
        ctx.fillStyle = dawnGrad;
        ctx.fillRect(0, 0, w, h);
      }

      // 2.6) Concert Hall Overhead Stage Spotlight & Velvet Vignette on 100% Finale
      if (finaleExpand > 0.01) {
        // Gentle velvet darkening around outer edges (eye-safe, concert hall hush)
        const vignette = ctx.createRadialGradient(
          w * 0.5,
          h * 0.36,
          Math.min(w, h) * 0.14,
          w * 0.5,
          h * 0.45,
          Math.max(w, h) * 0.78,
        );
        vignette.addColorStop(0, "rgba(4, 8, 10, 0)");
        vignette.addColorStop(0.65, `rgba(3, 6, 9, ${0.42 * finaleExpand})`);
        vignette.addColorStop(1, `rgba(2, 4, 6, ${0.78 * finaleExpand})`);
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, w, h);

        // Warm champagne overhead recital spotlight cone from top center
        const spot = ctx.createRadialGradient(
          w * 0.5,
          -h * 0.08,
          10,
          w * 0.5,
          h * 0.34,
          Math.max(w * 0.46, h * 0.58),
        );
        spot.addColorStop(0, `rgba(232, 208, 152, ${0.14 * finaleExpand})`);
        spot.addColorStop(0.42, `rgba(216, 188, 126, ${0.065 * finaleExpand})`);
        spot.addColorStop(1, "rgba(4, 8, 10, 0)");
        ctx.fillStyle = spot;
        ctx.fillRect(0, 0, w, h);
      }

      // 3) Concert Hall Mode ONLY: bokeh + 3D Perlin particles + Touch Pianist orbs + Live Mini-Score
      // (In Vinyl DJ & Launchpad Modes, the entire experience is replaced by dedicated DJ deck visuals!)
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      if (isConcertTheme) {
        const loSprites = bokehLoSpritesRef.current!;
        const hiSprites = bokehHiSpritesRef.current!;
        for (const b of bgBokehRef.current) {
          const sprite = b.blurHi ? hiSprites[b.tintIndex] : loSprites[b.tintIndex];
          const d = b.radius * 2;
          ctx.globalAlpha = 0.85;
          ctx.drawImage(sprite, b.x - b.radius, b.y - b.radius, d, d);
        }

        // 4) Exact Touch Pianist DecayParticleManager (ADD blend + 3D Perlin + warpSlope-synced -camDeltaPx)
        const noteSprites = noteSpritesRef.current!;
        const pDecay = Math.pow(0.96, 0.0625 * dt);
        for (let i = st.particles.length - 1; i >= 0; i--) {
          const p = st.particles[i];
          const vx = Math.abs(0.18181 * dt * Math.cos(2 * Math.PI * perlin.get(0.01 * p.x, 0.01 * p.y, p.perlinZ)));
          const vy = 0.09 * dt * Math.sin(2 * Math.PI * perlin.get(0.005 * p.x, 0.005 * p.y, p.perlinZ));
          p.x = p.x - vx - camDeltaPx;
          p.y = p.y + vy;
          p.perlinZ = p.perlinZ + 0.01 > 1 ? 0 : p.perlinZ + 0.01;
          p.scale *= pDecay;
          p.alpha *= pDecay;

          if (p.alpha < 0.01 || p.x < -p.scale) {
            st.particles.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = p.alpha * 0.85;
          ctx.drawImage(
            noteSprites[p.tintIndex],
            p.x - p.scale * 0.5,
            p.y - p.scale * 0.5,
            p.scale,
            p.scale,
          );
        }

        // 5) Exact Touch Pianist ConductorNoteVis (ADD blend + 3x->0.9x + 0.95x alpha + 3D Perlin drift)
        const bubbleDecay = Math.pow(0.9, 0.0625 * dt);
        const playedScaleDecay = Math.pow(0.9, 0.0625 * dt);
        const playedAlphaDecay = Math.pow(0.95, 0.0625 * dt);

        for (const nv of st.notes) {
          if (nv.alpha < 0.01) continue;
          // In Concert Hall theme, hide trailing auto-played follower orbs so 1 tap = 1 clear orb
          if (nv.isFollower) continue;

          if (nv.isPlayed) {
            nv.scaleMul *= playedScaleDecay;
            nv.alpha *= playedAlphaDecay;
            const pxWorld = nv.curX * w * warpSlope;
            const pyWorld = nv.curY * h;
            const dx = 0.18181 * dt * Math.cos(2 * Math.PI * perlin.get(0.01 * pxWorld, 0.01 * pyWorld, 0));
            const dy = 0.09 * dt * Math.sin(2 * Math.PI * perlin.get(0.001 * pxWorld, 0.001 * pyWorld, 0));
            nv.curX -= Math.abs(dx) / Math.max(400, w * warpSlope);
            nv.curY += dy / Math.max(400, h);
          } else if (nv.bubbleScale > 0.001) {
            nv.bubbleScale *= bubbleDecay;
          }

          const sx = warpX(nv.curX, st.camAtPixel, w);
          if (sx < -120 || sx > w + 120) continue;
          const sy = nv.curY * h;

          const baseDiameter = 0.003125 * h * 0.5 * nv.sizeMul * 72;
          const diameter = baseDiameter * (nv.isPlayed ? nv.scaleMul : 1 + nv.bubbleScale);

          if (nv.isPlayed && nv.emitParticlesAllowed && nv.alpha > 0.03) {
            if (Math.random() > Math.min(1, st.particles.length / 50)) {
              st.particles.push({
                x: sx,
                y: sy,
                scale: diameter * 0.9,
                alpha: 1,
                tintIndex: nv.tintIndex,
                perlinZ: 0.1 * Math.random() + 0.3,
              });
            }
          }

          ctx.globalAlpha = nv.alpha;
          ctx.drawImage(
            noteSprites[nv.tintIndex],
            sx - diameter * 0.5,
            sy - diameter * 0.5,
            diameter,
            diameter,
          );
        }

        // 6) Live Mini-Score Progress (bottom) -> seamlessly rises & expands into Upper-Stage Finale Tapestry at 100%!
        if (st.miniDots.length > 0) {
          const marginX = w * (0.14 - finaleExpand * 0.03); // widens gracefully to 78% stage width on finale
          const scoreW = w - marginX * 2;
          const miniTop = h - 68;
          const miniH = 34;
          const finaleTop = h * 0.14;
          const finaleH = h * 0.27;

          const curTop = miniTop + (finaleTop - miniTop) * finaleExpand;
          const curH = miniH + (finaleH - miniH) * finaleExpand;
          const dotScale = 1 + finaleExpand * 1.85;

          for (const d of st.miniDots) {
            const played = st.isCompleted || d.bunchIndex < st.nextTargetBunchIndex;
            const dx = marginX + d.normX * scoreW;
            const dy = curTop + d.normY * curH;
            const r = d.radius * dotScale;

            if (played) {
              const [cr, cg, cb] = PARLIAMENT_NOTES[d.tintIndex];
              const shimmer =
                finaleExpand > 0.1
                  ? 0.56 + 0.18 * Math.sin(now * 0.0016 + d.normX * 7)
                  : 0.85;
              ctx.globalAlpha = shimmer;
              // Warm champagne-gold tint blend on finale so the score tapestry matches the concert-hall lighting
              const mix = finaleExpand * 0.42;
              const rr = Math.round(Math.min(238, cr + 28) * (1 - mix) + 224 * mix);
              const gg = Math.round(Math.min(232, cg + 32) * (1 - mix) + 200 * mix);
              const bb = Math.round(Math.min(212, cb + 24) * (1 - mix) + 144 * mix);
              ctx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
            } else {
              ctx.globalAlpha = 0.24 * (1 - finaleExpand);
              ctx.fillStyle = "rgb(75, 135, 152)";
            }
            ctx.beginPath();
            ctx.arc(dx, dy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (isPipesTheme) {
        // --- RECITAL BAR: Senior-Friendly 1-Touch = 1-Bar Steady Glide & Golden Arrival ---
        const loSprites = bokehLoSpritesRef.current!;
        const hiSprites = bokehHiSpritesRef.current!;
        for (const b of bgBokehRef.current) {
          const sprite = b.blurHi ? hiSprites[b.tintIndex] : loSprites[b.tintIndex];
          const d = b.radius * 2;
          ctx.globalAlpha = 0.65;
          ctx.drawImage(sprite, b.x - b.radius, b.y - b.radius, d, d);
        }
        // Restore full opacity while keeping exact Concert Hall ("연주장") screen light blending
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "screen";

        // Keep zero stray sparks/ripples/flashes so motion stays serene and eye-safe
        st.pipeStageGlow = 0;
        st.pipeRipples = [];
        st.pipeSparks = [];

        const centerX = w * 0.5;

        // Linear tracking using ultra-responsive st.pipeCamPos with generous horizontal spacing on mobile & desktop
        st.vinylGlow *= Math.pow(0.94, dt * 0.0625);
        const linearScale = w < 640 ? Math.max(w * 1.75, 680) : Math.max(w * 1.05, 1060);
        const pipeLinearX = (worldC: number): number => {
          const cDist = worldC - st.pipeCamPos;
          return centerX + cDist * linearScale;
        };
        st.pipeHitRipples = [];

        const playedScaleDecay = Math.pow(0.9, 0.0625 * dt);
        const playedAlphaDecay = Math.pow(0.994, 0.0625 * dt);

        // 2) Natural Concert-Hall feedback: clean next bar -> radiant bloom ON touch -> soft echo gliding off left
        for (const pb of st.pipeBars) {
          if (pb.alpha < 0.01) continue;

          if (pb.isPlayed) {
            pb.scaleMul = 1 + (pb.scaleMul - 1) * playedScaleDecay;
            pb.alpha *= playedAlphaDecay;
          }

          const worldC = st.bunchPositions[pb.bunchIndex] ?? 0;
          const sx = pipeLinearX(worldC);
          if (sx < -120 || sx > w + 120) continue;
          const sy = pb.normY * h;

          const isChord = pb.noteCount >= 2;
          const segCount = !isChord ? 1 : pb.noteCount === 2 ? 2 : 3;
          const playedPulse = pb.isPlayed ? Math.max(0, pb.scaleMul - 1) : 0;

          // Real note length & dynamics reflected in bar height
          const durFactor = Math.max(0.78, Math.min(1.42, 0.76 + (pb.durationMs / 650) * 0.44));
          const velFactor = 0.88 + pb.velocity * 0.28;

          // ALL unplayed bars share the exact same calm size & brightness (zero jump on the next bar!)
          // ONLY the touched bar (pb.isPlayed) expands and lights up!
          const baseBarW = w < 640 ? 11.5 : 11;
          const barW = pb.isPlayed ? baseBarW + Math.min(7, playedPulse * 5.5) : baseBarW;

          const singleH = Math.max(66, Math.min(132, h * 0.098 * durFactor * velFactor));
          const baseSegH =
            segCount === 1
              ? singleH
              : segCount === 2
                ? Math.max(44, Math.min(72, h * 0.066 * Math.min(1.2, durFactor)))
                : Math.max(34, Math.min(56, h * 0.052 * Math.min(1.18, durFactor)));
          const segH = pb.isPlayed
            ? baseSegH * (0.95 + Math.min(0.28, playedPulse * 0.22))
            : baseSegH * 0.92;
          const segGap = segCount === 1 ? 0 : 9;

          const leftEdgeFade =
            pb.isPlayed && sx < centerX
              ? Math.pow(Math.max(0, Math.min(1, sx / Math.max(1, centerX))), 1.2)
              : 1;

          const fillAlpha = pb.isPlayed
            ? Math.min(1, 0.34 + playedPulse * 0.66) * pb.alpha * leftEdgeFade
            : 0.48 * pb.alpha;
          if (fillAlpha < 0.01) continue;

          const litBoost = pb.isPlayed ? Math.min(0.75, playedPulse * 0.65) : 0;

          const totalStackH = segCount * segH + (segCount - 1) * segGap;
          const startTopY = sy - totalStackH * 0.5;

          ctx.save();
          // Compute exact Concert Hall ("연주장") PARLIAMENT_NOTES colors live at render time
          const segTintIndices =
            segCount === 1 ? [4] : segCount === 2 ? [4, 1] : [4, 3, 1];
          for (let s = 0; s < segCount; s += 1) {
            const [cr, cg, cb] = PARLIAMENT_NOTES[segTintIndices[s] ?? 4];
            const sr = Math.min(244, cr + 34);
            const sg = Math.min(234, cg + 34);
            const sb = Math.min(220, cb + 26);
            const r = Math.min(255, Math.round(sr + (255 - sr) * litBoost));
            const g = Math.min(255, Math.round(sg + (250 - sg) * litBoost));
            const b = Math.min(255, Math.round(sb + (226 - sb) * litBoost));
            const hiR = Math.min(255, Math.round(r + (255 - r) * 0.45));
            const hiG = Math.min(255, Math.round(g + (252 - g) * 0.45));
            const hiB = Math.min(255, Math.round(b + (234 - b) * 0.45));

            if (pb.isPlayed && playedPulse > 0.06) {
              ctx.shadowColor = `rgba(255, 244, 198, ${(Math.min(0.95, playedPulse * 0.85) * leftEdgeFade).toFixed(3)})`;
              ctx.shadowBlur = Math.min(28, playedPulse * 24) * leftEdgeFade;
            } else {
              ctx.shadowBlur = 0;
            }

            const pillGrad = ctx.createLinearGradient(sx - barW * 0.5, 0, sx + barW * 0.5, 0);
            pillGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(fillAlpha * 0.9).toFixed(3)})`);
            pillGrad.addColorStop(0.5, `rgba(${hiR}, ${hiG}, ${hiB}, ${fillAlpha.toFixed(3)})`);
            pillGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, ${(fillAlpha * 0.9).toFixed(3)})`);
            ctx.fillStyle = pillGrad;

            const segTop = startTopY + s * (segH + segGap);
            ctx.beginPath();
            ctx.roundRect(sx - barW * 0.5, segTop, barW, segH, barW * 0.5);
            ctx.fill();
          }
          ctx.restore();
        }
        st.djRipples = [];

        // 3) Unified Floating Pill-Bar Mini-Score (matches the main Recital Bars in shape, pitch layout, and color)
        if (st.miniDots.length > 0) {
          const marginX = w * (0.14 - finaleExpand * 0.03);
          const scoreW = w - marginX * 2;
          const miniTop = h - 68;
          const miniH = 34;
          const finaleTop = h * 0.14;
          const finaleH = h * 0.27;

          const curTop = miniTop + (finaleTop - miniTop) * finaleExpand;
          const curH = miniH + (finaleH - miniH) * finaleExpand;
          const barW = 2.6 + finaleExpand * 2.4;
          const baseBarH = 7.5 + finaleExpand * 12;

          for (const d of st.miniDots) {
            const played = st.isCompleted || d.bunchIndex < st.nextTargetBunchIndex;
            const dx = marginX + d.normX * scoreW;
            const dy = curTop + d.normY * curH;
            const bh = baseBarH * (d.radius > 2.3 ? 1.18 : 0.96);

            const [cr, cg, cb] = PARLIAMENT_NOTES[d.tintIndex];
            const sr = Math.min(244, cr + 34);
            const sg = Math.min(234, cg + 34);
            const sb = Math.min(220, cb + 26);

            if (played) {
              const shimmer =
                finaleExpand > 0.1
                  ? 0.62 + 0.18 * Math.sin(now * 0.0016 + d.normX * 7)
                  : 0.88;
              const mix = 0.22 + finaleExpand * 0.36;
              const rr = Math.min(255, Math.round(sr * (1 - mix) + 244 * mix));
              const gg = Math.min(255, Math.round(sg * (1 - mix) + 224 * mix));
              const bb = Math.min(255, Math.round(sb * (1 - mix) + 174 * mix));
              ctx.globalAlpha = shimmer;
              ctx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
            } else {
              ctx.globalAlpha = 0.3 * (1 - finaleExpand);
              ctx.fillStyle = `rgb(${sr}, ${sg}, ${sb})`;
            }
            ctx.beginPath();
            ctx.roundRect(dx - barW * 0.5, dy - bh * 0.5, barW, bh, barW * 0.5);
            ctx.fill();
          }
        }
      } else if (isDuoTheme) {
        // --- DUO STAGE: Exact Concert Hall ("연주장") Orbs & Decay Particles placed Left (Chord) / Right (Single) ---
        const loSprites = bokehLoSpritesRef.current!;
        const hiSprites = bokehHiSpritesRef.current!;
        for (const b of bgBokehRef.current) {
          const sprite = b.blurHi ? hiSprites[b.tintIndex] : loSprites[b.tintIndex];
          const d = b.radius * 2;
          ctx.globalAlpha = 0.85;
          ctx.drawImage(sprite, b.x - b.radius, b.y - b.radius, d, d);
        }

        const noteSprites = noteSpritesRef.current!;
        st.duoStarAppear += (1 - st.duoStarAppear) * (1 - Math.exp(-dt * 0.018));
        const appearEase = Math.max(0, Math.min(1, st.duoStarAppear));

        // 1) Exact Concert Hall DecayParticleManager
        const pDecay = Math.pow(0.96, 0.0625 * dt);
        for (let i = st.particles.length - 1; i >= 0; i--) {
          const p = st.particles[i];
          const vx = 0.08 * dt * Math.cos(2 * Math.PI * perlin.get(0.01 * p.x, 0.01 * p.y, p.perlinZ));
          const vy = 0.09 * dt * Math.sin(2 * Math.PI * perlin.get(0.005 * p.x, 0.005 * p.y, p.perlinZ));
          p.x += vx;
          p.y += vy;
          p.perlinZ = p.perlinZ + 0.01 > 1 ? 0 : p.perlinZ + 0.01;
          p.scale *= pDecay;
          p.alpha *= pDecay;

          if (p.alpha < 0.01 || p.x < -p.scale || p.x > w + p.scale) {
            st.particles.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = p.alpha * 0.85;
          ctx.drawImage(
            noteSprites[p.tintIndex],
            p.x - p.scale * 0.5,
            p.y - p.scale * 0.5,
            p.scale,
            p.scale,
          );
        }

        // 2) Exact Concert Hall ConductorNoteVis: current unplayed step + fading played steps
        const bubbleDecay = Math.pow(0.9, 0.0625 * dt);
        const playedScaleDecay = Math.pow(0.9, 0.0625 * dt);
        const playedAlphaDecay = Math.pow(0.95, 0.0625 * dt);
        const nudgeWiggleX =
          st.duoGuidePulse > 0.02 ? Math.sin(now * 0.045) * st.duoGuidePulse * 9 : 0;

        for (const nv of st.notes) {
          if (nv.isFollower || nv.alpha < 0.01) continue;
          const isCurrentTarget = !nv.isPlayed && nv.bunchIndex === st.nextTargetBunchIndex;
          if (!nv.isPlayed && !isCurrentTarget) continue;

          if (nv.isPlayed) {
            nv.scaleMul *= playedScaleDecay;
            nv.alpha *= playedAlphaDecay;
            const pyWorld = nv.curY * h;
            const dy = 0.09 * dt * Math.sin(2 * Math.PI * perlin.get(0.001 * (nv.bunchIndex * 40), 0.001 * pyWorld, 0));
            nv.curY += dy / Math.max(400, h);
          } else if (nv.bubbleScale > 0.001) {
            nv.bubbleScale *= bubbleDecay;
          }

          const side: "left" | "right" =
            duoSidesRef.current[nv.bunchIndex] ?? "right";
          const sx = (side === "left" ? 0.25 : 0.75) * w + (isCurrentTarget ? nudgeWiggleX : 0);
          const sy = nv.curY * h;

          const baseDiameter = 0.003125 * h * 0.5 * nv.sizeMul * 72;
          const diameter =
            baseDiameter *
            (nv.isPlayed
              ? nv.scaleMul
              : (1 + nv.bubbleScale + st.duoGuidePulse * 0.22) * (0.82 + appearEase * 0.18));

          if (nv.isPlayed && nv.emitParticlesAllowed && nv.alpha > 0.03) {
            if (Math.random() > Math.min(1, st.particles.length / 50)) {
              st.particles.push({
                x: sx,
                y: sy,
                scale: diameter * 0.9,
                alpha: 1,
                tintIndex: nv.tintIndex,
                perlinZ: 0.1 * Math.random() + 0.3,
              });
            }
          }

          ctx.globalAlpha = nv.isPlayed ? nv.alpha : nv.alpha * appearEase;
          ctx.drawImage(
            noteSprites[nv.tintIndex],
            sx - diameter * 0.5,
            sy - diameter * 0.5,
            diameter,
            diameter,
          );
        }

        // Wrong-side gentle miss cue (soft warm-coral fading cross at tapped spot)
        for (let i = st.duoMissFx.length - 1; i >= 0; i -= 1) {
          const mf = st.duoMissFx[i];
          mf.ageMs += dt;
          if (mf.ageMs >= mf.durMs) {
            st.duoMissFx.splice(i, 1);
            continue;
          }
          const u = mf.ageMs / mf.durMs;
          const alpha = Math.sin((1 - u) * Math.PI * 0.5) * 0.75;
          const shakeX = Math.sin(u * Math.PI * 5) * (1 - u) * 5;
          const arm = 11 + u * 4;
          const mx = mf.x + shakeX;
          const my = mf.y;

          ctx.save();
          ctx.globalCompositeOperation = "source-over";
          const mg = ctx.createRadialGradient(mx, my, 0, mx, my, 36);
          mg.addColorStop(0, `rgba(244, 114, 128, ${(alpha * 0.35).toFixed(3)})`);
          mg.addColorStop(1, "rgba(244, 114, 128, 0)");
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.arc(mx, my, 36, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `rgba(251, 146, 158, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 2.2;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(mx - arm, my - arm);
          ctx.lineTo(mx + arm, my + arm);
          ctx.moveTo(mx + arm, my - arm);
          ctx.lineTo(mx - arm, my + arm);
          ctx.stroke();
          ctx.restore();
        }

        // 3) Exact Concert Hall Mini-Score Progress (bottom -> rises into Finale Tapestry at 100%)
        if (st.miniDots.length > 0) {
          const marginX = w * (0.14 - finaleExpand * 0.03);
          const scoreW = w - marginX * 2;
          const miniTop = h - 68;
          const miniH = 34;
          const curTop = miniTop + (h * 0.14 - miniTop) * finaleExpand;
          const curH = miniH + (h * 0.27 - miniH) * finaleExpand;
          const dotScale = 1 + finaleExpand * 1.85;

          for (const d of st.miniDots) {
            const played = st.isCompleted || d.bunchIndex < st.nextTargetBunchIndex;
            const dx = marginX + d.normX * scoreW;
            const dy = curTop + d.normY * curH;
            const r = d.radius * dotScale;

            if (played) {
              const [cr, cg, cb] = PARLIAMENT_NOTES[d.tintIndex];
              const shimmer =
                finaleExpand > 0.1
                  ? 0.56 + 0.18 * Math.sin(now * 0.0016 + d.normX * 7)
                  : 0.85;
              ctx.globalAlpha = shimmer;
              const mix = finaleExpand * 0.42;
              const rr = Math.round(Math.min(238, cr + 28) * (1 - mix) + 224 * mix);
              const gg = Math.round(Math.min(232, cg + 32) * (1 - mix) + 200 * mix);
              const bb = Math.round(Math.min(212, cb + 24) * (1 - mix) + 144 * mix);
              ctx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
            } else {
              ctx.globalAlpha = 0.24 * (1 - finaleExpand);
              ctx.fillStyle = "rgb(75, 135, 152)";
            }
            ctx.beginPath();
            ctx.arc(dx, dy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      ctx.restore();

      // 7) Full-Stage Typography Compositing onto Canvas during Recording
      // (So the saved .mp4/.webm video captures lyrics, expression markings, song title, and 100% Curtain Call!)
      const ov = stageOverlayRef.current;
      if (ov.isRecording) {
        const serifFont = '"Cormorant Garamond", "Gowun Batang", "AppleMyungjo", Georgia, serif';
        ctx.save();
        ctx.globalCompositeOperation = "source-over";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        if (!st.isCompleted) {
          if (ov.activeAmazingGraceLyric) {
            // Amazing Grace synced Korean lyrics at top of stage
            const lyr = ov.activeAmazingGraceLyric;
            const fullLine = lyr.sung + lyr.rest;
            const fontSize = w < 640 ? 24 : 34;
            ctx.font = `400 ${fontSize}px ${serifFont}`;
            const fullW = ctx.measureText(fullLine).width;
            const startX = w * 0.5 - fullW * 0.5;
            const yMain = w < 640 ? 84 : 96;

            ctx.textAlign = "left";
            ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
            ctx.shadowBlur = 12;
            if (lyr.sung) {
              ctx.fillStyle = "#f7ecd2";
              ctx.fillText(lyr.sung, startX, yMain);
            }
            if (lyr.rest) {
              const sungW = lyr.sung ? ctx.measureText(lyr.sung).width : 0;
              ctx.fillStyle = "rgba(212, 226, 232, 0.45)";
              ctx.fillText(lyr.rest, startX + sungW, yMain);
            }
            ctx.shadowBlur = 0;
            ctx.textAlign = "center";

            if (lyr.nextLine) {
              ctx.font = `400 ${w < 640 ? 14 : 16}px ${serifFont}`;
              ctx.fillStyle = "rgba(212, 226, 232, 0.40)";
              ctx.fillText(lyr.nextLine, w * 0.5, yMain + 32);
            }
          } else {
            // Classical sheet-music expression marking at top of stage
            const exprLabel =
              ov.currentStepIdx === 0
                ? "Prelude"
                : ov.tempoZone === "fast"
                  ? "Allegro"
                  : ov.tempoZone === "slow"
                    ? "Adagio"
                    : "Moderato";
            const exprSub =
              ov.currentStepIdx === 0
                ? "아무 키나 화면을 눌러 첫 음을 열어보세요"
                : ov.tempoZone === "fast"
                  ? "경쾌하고 생동감 있게 이어 쳐보세요"
                  : ov.tempoZone === "slow"
                    ? "여운을 느끼며 천천히 숨을 골라보세요"
                    : "편안한 정박으로 이어가 보세요";
            const accentColor =
              ov.currentStepIdx === 0
                ? "rgba(216, 192, 138, 0.85)"
                : ov.tempoZone === "fast"
                  ? "rgba(253, 230, 138, 0.92)"
                  : ov.tempoZone === "slow"
                    ? "rgba(199, 210, 254, 0.88)"
                    : "rgba(207, 250, 254, 0.72)";

            ctx.font = `italic 400 14px ${serifFont}`;
            ctx.fillStyle = accentColor;
            ctx.fillText(`—   ${exprLabel}   —`, w * 0.5, 76);

            ctx.font = `400 15px ${serifFont}`;
            ctx.fillStyle =
              ov.tempoZone === "fast"
                ? "rgba(245, 219, 176, 0.92)"
                : ov.tempoZone === "slow"
                  ? "rgba(206, 218, 246, 0.88)"
                  : "rgba(216, 234, 238, 0.78)";
            ctx.fillText(exprSub, w * 0.5, 100);
          }

          // Bottom song title & progress
          const pct = Math.min(100, Math.round((ov.currentStepIdx / Math.max(1, ov.totalSteps)) * 100));
          ctx.font = `400 12px ${serifFont}`;
          ctx.fillStyle = "rgba(207, 250, 254, 0.58)";
          ctx.fillText(`${ov.activeSongLabel}  ·  ${pct}%`, w * 0.5, h - 18);
        } else if (finaleExpand > 0.25) {
          // 100% Classical Recital Curtain Call directly on canvas for recorded video
          const fadeIn = Math.min(1, (finaleExpand - 0.25) / 0.75);
          const scrimGrad = ctx.createLinearGradient(0, h * 0.45, 0, h);
          scrimGrad.addColorStop(0, "rgba(3, 6, 8, 0)");
          scrimGrad.addColorStop(0.5, `rgba(4, 9, 13, ${0.72 * fadeIn})`);
          scrimGrad.addColorStop(1, `rgba(3, 6, 8, ${0.94 * fadeIn})`);
          ctx.fillStyle = scrimGrad;
          ctx.fillRect(0, h * 0.45, w, h * 0.55);

          ctx.globalAlpha = fadeIn;
          const baseY = h * 0.56;
          ctx.font = `italic 400 14px ${serifFont}`;
          ctx.fillStyle = "rgba(216, 192, 138, 0.85)";
          ctx.fillText("—   Fine   —", w * 0.5, baseY);

          ctx.font = `400 14px ${serifFont}`;
          ctx.fillStyle = "rgba(216, 192, 138, 0.92)";
          ctx.fillText(ov.activeSongMeta.composer.toUpperCase(), w * 0.5, baseY + 28);

          ctx.font = `400 ${w < 640 ? 28 : 42}px ${serifFont}`;
          ctx.fillStyle = "#f6efe2";
          ctx.fillText(ov.activeSongMeta.title, w * 0.5, baseY + 68);

          ctx.font = `400 16px ${serifFont}`;
          ctx.fillStyle = "rgba(232, 222, 200, 0.75)";
          ctx.fillText("오늘의 연주가 아름답게 마무리되었습니다", w * 0.5, baseY + 108);

          ctx.font = `400 13px ${serifFont}`;
          ctx.fillStyle = "rgba(216, 192, 138, 0.80)";
          ctx.fillText(
            `연주 시간 ${formatDurationKorean(ov.finaleStats.elapsedSec)}   |   완주한 음표 ${ov.finaleStats.steps}음`,
            w * 0.5,
            baseY + 142,
          );
        }

        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [payload]);

  const ensureAudioReady = async () => {
    const engine = engineRef.current;
    if (!engine) return;
    await engine.init(0);
    if (!audioReady) {
      setAudioReady(true);
      await engine.loadSalamanderSamples(undefined, (loaded, total) => {
        setSampleProgress({ loaded, total });
      });
    }
  };

  useEffect(() => {
    return () => {
      if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
      if (recordAutoStopTimerRef.current !== null) window.clearTimeout(recordAutoStopTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // noop
        }
      }
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
      }
    };
  }, []);

  const triggerDownloadUrl = (url: string, filename: string) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const formatRecordClock = (sec: number): string => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const handleToggleRecord = async (e: React.MouseEvent) => {
    e.stopPropagation();

    // Stop active recording
    if (isRecording) {
      if (recordAutoStopTimerRef.current !== null) {
        window.clearTimeout(recordAutoStopTimerRef.current);
        recordAutoStopTimerRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    // Start new recording (60fps Canvas + Master Stereo Web Audio)
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === "undefined") return;

    await ensureAudioReady();
    const audioStream = engineRef.current?.getAudioStream() ?? null;
    const videoStream = canvas.captureStream(60);
    const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    if (audioStream) {
      combinedTracks.push(...audioStream.getAudioTracks());
    }
    const combinedStream = new MediaStream(combinedTracks);

    const mimeCandidates = [
      "video/mp4;codecs=avc1,mp4a.40.2",
      "video/mp4",
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ];
    const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
    const ext = chosenMime.startsWith("video/mp4") ? "mp4" : "webm";

    const safeName = activeSongMeta.title
      .replace(/[^\p{L}\p{N}\s_-]/gu, "")
      .trim()
      .replace(/\s+/g, "_") || "touch_piano";
    const filename = `${safeName}_연주영상.${ext}`;

    recordChunksRef.current = [];
    const recorder = new MediaRecorder(combinedStream, {
      ...(chosenMime ? { mimeType: chosenMime } : {}),
      videoBitsPerSecond: 5_000_000,
      audioBitsPerSecond: 192_000,
    });

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        recordChunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = () => {
      if (recordTimerRef.current !== null) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      setIsRecording(false);
      videoStream.getTracks().forEach((t) => t.stop());

      if (recordChunksRef.current.length === 0) return;
      const blob = new Blob(recordChunksRef.current, {
        type: chosenMime || "video/webm",
      });
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
      }
      const url = URL.createObjectURL(blob);
      recordedUrlRef.current = url;
      setRecordedVideo({ url, filename });
      triggerDownloadUrl(url, filename);
    };

    mediaRecorderRef.current = recorder;
    recorder.start(250);
    setIsRecording(true);
    setRecordingSec(0);
    if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
    recordTimerRef.current = window.setInterval(() => {
      setRecordingSec((prev) => prev + 1);
    }, 1000);
  };

  const stopAutoPlay = () => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    setIsAutoPlaying(false);
  };

  const handleToggleAutoPlay = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isAutoPlaying) {
      stopAutoPlay();
      engineRef.current?.stopAll(160);
      return;
    }
    await ensureAudioReady();
    const isBuiltInMoonlight = selectedSongId === "moonlight";
    const fallbackMs = isBuiltInMoonlight
      ? 310
      : selectedSongId === "bach_prelude"
        ? 1180
        : granularity === "half_bar"
          ? 1120
          : 620;

    setIsAutoPlaying(true);

    const scheduleAutoTick = () => {
      const engine = engineRef.current;
      if (!engine) return;
      const curStep = engine.getCurrentStep();
      const ok = engine.triggerNextStep(undefined, true);
      if (!ok) {
        stopAutoPlay();
        return;
      }
      const nextStep = engine.getCurrentStep();
      const exactDelay =
        typeof curStep?.timeMs === "number" && typeof nextStep?.timeMs === "number"
          ? Math.max(180, Math.min(2200, nextStep.timeMs - curStep.timeMs))
          : fallbackMs;
      autoTimerRef.current = window.setTimeout(scheduleAutoTick, exactDelay);
    };

    scheduleAutoTick();
  };

  const handleReset = (e: React.MouseEvent) => {
    e.stopPropagation();
    stopAutoPlay();
    engineRef.current?.reset();
    setCurrentStepIdx(0);
    rebuildVisualScore(payload);
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (perfRef.current.isCompleted) return;
    if ((e.target as HTMLElement).closest("[data-hud='true']")) return;
    if (isAutoPlaying) stopAutoPlay();
    const engine = engineRef.current;
    if (!engine) return;
    const verdict = engine.evaluatePointerDown(e);
    if (!verdict.accepted) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const posSide: "left" | "right" = e.clientX - rect.left < rect.width * 0.5 ? "left" : "right";
    const expectedDuoSide: "left" | "right" =
      duoSidesRef.current[perfRef.current.nextTargetBunchIndex] ?? "right";

    // Support both screen-half position AND mouse left/right buttons seamlessly:
    // - Mouse right-click (button === 2) is always "right"
    // - Mouse left-click (button === 0) counts as "left" when target is left (even if cursor is on the right half),
    //   and follows screen position when target is right (so clicking right half with left-click also works!)
    const tappedSide: "left" | "right" =
      e.pointerType === "mouse"
        ? e.button === 2
          ? "right"
          : expectedDuoSide === "left"
            ? "left"
            : posSide
        : posSide;
    perfRef.current.duoLastTap = { side: tappedSide, x: e.clientX, y: e.clientY };

    let playScale = verdict.dynamicScale;
    if (visualThemeRef.current === "duo") {
      const expectedSide: "left" | "right" =
        duoSidesRef.current[perfRef.current.nextTargetBunchIndex] ?? "right";

      const triggerDuoMiss = (mx: number, my: number) => {
        const st = perfRef.current;
        st.duoLastTap = null;
        st.duoGuidePulse = 1;
        st.duoMissFx.push({ x: mx, y: my, ageMs: 0, durMs: 420 });
        if (st.duoMissFx.length > 6) st.duoMissFx.shift();
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          navigator.vibrate([18, 35, 18]);
        }
        if (audioReady) {
          engineRef.current?.playSoftMissCue();
        } else {
          void ensureAudioReady().then(() => {
            engineRef.current?.playSoftMissCue();
          });
        }
      };

      // If left lands while waiting on a right-first simultaneous chord tap, cancel the miss timer & play!
      if (tappedSide === "left" && duoChordGraceTimerRef.current !== null) {
        window.clearTimeout(duoChordGraceTimerRef.current);
        duoChordGraceTimerRef.current = null;
      }

      if (tappedSide !== expectedSide) {
        // Release single-touch lock so a simultaneous other-hand touch or immediate correction isn't blocked
        engine.revertPointerLock(e.pointerId);

        if (expectedSide === "left" && tappedSide === "right") {
          // On a Left (chord) step, allow simultaneous Left+Right even if Right touches up to 85ms earlier;
          // if no Left touch arrives within 85ms, treat as Right-only miss.
          if (duoChordGraceTimerRef.current !== null) {
            window.clearTimeout(duoChordGraceTimerRef.current);
          }
          const missX = e.clientX;
          const missY = e.clientY;
          duoChordGraceTimerRef.current = window.setTimeout(() => {
            duoChordGraceTimerRef.current = null;
            triggerDuoMiss(missX, missY);
          }, 85);
          return;
        }

        triggerDuoMiss(e.clientX, e.clientY);
        return;
      }
      playScale = Math.min(1.2, playScale * 1.06);
    }

    if (audioReady) {
      engine.triggerNextStep(playScale);
    } else {
      void ensureAudioReady().then(() => {
        engineRef.current?.triggerNextStep(playScale);
      });
    }
  };

  const handleNextSong = () => {
    const allIds = BUILTIN_SONGS.map((s) => s.id);
    if (allIds.length <= 1) {
      engineRef.current?.reset();
      setCurrentStepIdx(0);
      rebuildVisualScore(payload);
      return;
    }
    const currIdx = allIds.indexOf(selectedSongId);
    const nextId = allIds[(currIdx + 1) % allIds.length];
    setSelectedSongId(nextId);
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    engineRef.current?.handlePointerUp(e.pointerId);
    for (const nv of perfRef.current.notes) {
      if (nv.isPlayed && nv.emitParticlesAllowed && !nv.holdUntilPedalReset && nv.durationMs <= 350) {
        nv.emitParticlesAllowed = false;
      }
    }
  };

  const handleUploadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as BalladStepsPayload;
        if (!Array.isArray(parsed.steps) || parsed.steps.length === 0) return;
        stopAutoPlay();
        setSelectedSongId("custom");
        setCustomTitle(file.name.replace(/\.json$/i, ""));
        setPayload(parsed);
        setCurrentStepIdx(0);
        rebuildVisualScore(parsed);
        engineRef.current?.loadPayload(parsed, { loop: false });
      } catch {
        // Ignore invalid JSON
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const activeSongMeta = useMemo(() => {
    if (customTitle) return { composer: "Special Recital", title: customTitle };
    const b = BUILTIN_SONGS.find((s) => s.id === selectedSongId);
    if (b) return { composer: b.composer, title: b.title };
    if (selectedSongId.startsWith("job:")) {
      const id = selectedSongId.slice(4);
      const found = savedJobs.find((j) => j.job_id === id);
      return { composer: "YouTube Piano Arrangement", title: found ? found.label : id };
    }
    return { composer: "Recital Hall", title: "Touch Piano" };
  }, [selectedSongId, customTitle, savedJobs]);

  const activeSongLabel = `${activeSongMeta.composer} — ${activeSongMeta.title}`;

  const activeAmazingGraceLyric = useMemo(() => {
    if (isCompleted) return null;
    const lyricsLines =
      selectedSongId === "mp_amazing_grace"
        ? AMAZING_GRACE_LYRICS
        : HYMN_LYRICS_BY_ID[selectedSongId];
    if (!lyricsLines || lyricsLines.length === 0) return null;
    // currentStepIdx is 1-based count of played steps (0 = before first tap, 1 = step 0 played, etc.)
    const playedStep = currentStepIdx - 1;
    if (playedStep < lyricsLines[0].startStep) {
      return {
        isPrelude: true,
        sung: "",
        rest: lyricsLines[0].text,
        nextLine: lyricsLines[1]?.text ?? null,
      };
    }
    const lineIdx = lyricsLines.findIndex(
      (l) => playedStep >= l.startStep && playedStep <= l.endStep,
    );
    const activeIdx = lineIdx >= 0 ? lineIdx : lyricsLines.length - 1;
    const line = lyricsLines[activeIdx];
    let charCount = 0;
    for (const [stIdx, count] of line.progressByStep) {
      if (playedStep >= stIdx) charCount = count;
    }
    return {
      isPrelude: false,
      sung: line.text.slice(0, charCount),
      rest: line.text.slice(charCount),
      nextLine: lyricsLines[activeIdx + 1]?.text ?? null,
    };
  }, [selectedSongId, currentStepIdx, isCompleted]);

  const isJobSong = selectedSongId.startsWith("job:");
  const totalSteps = payload.steps.length;
  visualThemeRef.current = visualTheme;

  stageOverlayRef.current = {
    isRecording,
    activeSongMeta,
    activeSongLabel,
    activeAmazingGraceLyric,
    tempoZone,
    currentStepIdx,
    totalSteps,
    showFinaleCard,
    finaleStats,
  };

  return (
    <div
      onPointerDown={handleStagePointerDown}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={handleStagePointerUp}
      onContextMenu={(e) => {
        if (visualTheme === "duo" && !(e.target as HTMLElement).closest("[data-hud='true']")) {
          e.preventDefault();
        }
      }}
      style={{ touchAction: "none" }}
      className="relative h-[100dvh] w-screen overflow-hidden bg-[#04080a] text-slate-100 select-none"
    >
      <canvas ref={canvasRef} className="fixed inset-0 h-full w-full" />

      {/* Minimal Floating Top Bar (mobile 2-row compact, desktop single-row, zero text wrap) */}
      <header
        data-hud="true"
        className={`fixed inset-x-0 top-0 z-20 flex flex-col gap-2 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] transition-opacity duration-700 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5 sm:py-3.5 lg:flex-nowrap ${isCompleted ? "opacity-35 hover:opacity-100" : "opacity-100"
          }`}
      >
        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
          <select
            value={selectedSongId}
            onChange={(e) => setSelectedSongId(e.target.value)}
            className="min-h-[36px] w-full min-w-0 truncate rounded-full border border-cyan-400/25 bg-[#041822]/80 px-3 py-1.5 text-xs font-medium text-cyan-50 backdrop-blur-md outline-none focus:border-lime-300/60 sm:min-h-0 sm:w-auto sm:max-w-[235px] sm:px-3.5 xl:max-w-[300px]"
          >
            <optgroup label="기본 연주곡 (클래식)">
              {BUILTIN_SONGS.filter(
                (s) =>
                  !s.id.startsWith("kids_") &&
                  !s.id.startsWith("hymn_") &&
                  s.id !== "mp_amazing_grace",
              ).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.composer} — {s.title}
                </option>
              ))}
            </optgroup>
            <optgroup label="찬송가 (한글 가사)">
              {BUILTIN_SONGS.filter((s) => s.id === "mp_amazing_grace").map((s) => (
                <option key={s.id} value={s.id}>
                  나 같은 죄인 살리신 (Amazing Grace)
                </option>
              ))}
              {HYMN_SONGS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </optgroup>
            <optgroup label="초보자 연습용 (어린이 동요)">
              {KIDS_CONCERT_SONGS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </optgroup>
            {customTitle && <option value="custom">{customTitle}</option>}
          </select>

          {isJobSong && (
            <div className="hidden items-center gap-1 rounded-full border border-cyan-400/20 bg-[#041822]/70 p-0.5 text-[11px] backdrop-blur-md md:inline-flex">
              <button
                type="button"
                onClick={() => setProfile(profile === "ballad_arp" ? "ballad_pulse" : "ballad_arp")}
                className="rounded-full bg-teal-600/80 px-2.5 py-1 font-medium text-white"
              >
                {profile === "ballad_arp" ? "아르페지오" : "펄스"}
              </button>
              <button
                type="button"
                onClick={() => setGranularity(granularity === "half_bar" ? "beat" : "half_bar")}
                className="rounded-full bg-cyan-700/80 px-2.5 py-1 font-medium text-white"
              >
                {granularity === "half_bar" ? "2박" : "1박"}
              </button>
            </div>
          )}
        </div>

        <div className="flex w-full items-center justify-between gap-1 sm:w-auto sm:justify-end sm:gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setVisualTheme((t) =>
                t === "concert"
                  ? "pipes"
                  : t === "pipes"
                    ? "vinyl"
                    : t === "vinyl"
                      ? "duo"
                      : "concert",
              );
            }}
            className={`inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[11px] font-semibold backdrop-blur-md transition sm:min-h-0 sm:px-3 sm:text-xs ${visualTheme === "pipes"
                ? "border border-[#e4c88b]/60 bg-[#e4c88b]/20 text-[#f8eed6]"
                : visualTheme === "vinyl"
                  ? "border border-[#d8c08a]/60 bg-[#d8c08a]/25 text-[#f7ecd2]"
                  : visualTheme === "duo"
                    ? "border border-[#d8c08a]/55 bg-[#0c2632]/80 text-[#f7ecd2]"
                    : "border border-cyan-300/45 bg-cyan-400/15 text-cyan-50 hover:bg-cyan-400/25"
              }`}
            title="연주장 → 리사이틀 바 → 턴테이블 → 듀오 스테이지"
          >
            {visualTheme === "pipes" ? (
              <BarChart3 className="h-3.5 w-3.5 text-[#e4c88b]" />
            ) : visualTheme === "vinyl" ? (
              <Disc3 className="h-3.5 w-3.5 text-[#d8c08a]" />
            ) : visualTheme === "duo" ? (
              <Columns2 className="h-3.5 w-3.5 text-[#e8cf92]" />
            ) : (
              <Music className="h-3.5 w-3.5 text-cyan-200" />
            )}
            <span className="hidden sm:inline">
              {visualTheme === "pipes"
                ? "리사이틀 바"
                : visualTheme === "vinyl"
                  ? "턴테이블"
                  : visualTheme === "duo"
                    ? "듀오 스테이지"
                    : "연주장"}
            </span>
          </button>

          <div
            onClick={(e) => e.stopPropagation()}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-0.5 rounded-full border border-cyan-400/20 bg-[#041822]/75 p-0.5 text-[11px] backdrop-blur-md sm:min-h-0 sm:text-xs"
            title="악기 음색 전환 (그랜드 피아노 / 클래식 기타)"
          >
            <button
              type="button"
              onClick={() => setSoundMode("piano")}
              className={`min-h-[30px] whitespace-nowrap rounded-full px-1.5 py-1 font-medium transition sm:min-h-0 sm:px-2.5 ${soundMode === "piano"
                  ? "bg-cyan-200/20 text-white"
                  : "text-cyan-100/65 hover:text-white"
                }`}
            >
              🎹 피아노
            </button>
            <button
              type="button"
              onClick={() => setSoundMode("guitar")}
              className={`min-h-[30px] whitespace-nowrap rounded-full px-1.5 py-1 font-medium transition sm:min-h-0 sm:px-2.5 ${soundMode === "guitar"
                  ? "bg-[#e4c88b]/25 text-[#faf0d7]"
                  : "text-cyan-100/65 hover:text-white"
                }`}
            >
              🎸 <span className="hidden sm:inline">클래식 </span>기타{instrumentLoading && soundMode === "guitar" ? "…" : ""}
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleRecord}
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-1.5 text-[11px] font-semibold backdrop-blur-md transition sm:min-h-0 sm:gap-1.5 sm:px-3.5 sm:text-xs ${isRecording
                ? "border border-rose-400/60 bg-rose-500/85 text-white shadow-[0_0_18px_rgba(244,63,94,0.35)]"
                : "border border-cyan-400/20 bg-[#041822]/75 text-cyan-50 hover:bg-[#082c3d]"
              }`}
            title="내 연주 화면과 피아노 소리를 영상으로 녹화"
          >
            {isRecording ? (
              <>
                <Square className="h-3 w-3 fill-current" />
                <span className="font-mono">{formatRecordClock(recordingSec)}</span>
              </>
            ) : (
              <>
                <Video className="h-3.5 w-3.5 text-rose-300" />
                <span>녹화</span>
              </>
            )}
          </button>

          {recordedVideo && !isRecording && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                triggerDownloadUrl(recordedVideo.url, recordedVideo.filename);
              }}
              className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#d8c08a]/40 bg-[#d8c08a]/15 px-3 py-1.5 text-xs font-medium text-[#f3ead3] backdrop-blur-md transition hover:bg-[#d8c08a]/25 sm:inline-flex"
              title="방금 녹화한 연주 영상 다시 저장"
            >
              <Download className="h-3.5 w-3.5 text-[#d8c08a]" />
              <span>영상 저장</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleAutoPlay}
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-1.5 text-[11px] font-semibold backdrop-blur-md transition sm:min-h-0 sm:gap-1.5 sm:px-3.5 sm:text-xs ${isAutoPlaying
                ? "bg-lime-300 text-slate-950"
                : "border border-cyan-400/20 bg-[#041822]/75 text-cyan-50 hover:bg-[#082c3d]"
              }`}
          >
            {isAutoPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isAutoPlaying ? (
              "정지"
            ) : (
              <span>
                자동<span className="hidden sm:inline"> 연주</span>
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-cyan-400/20 bg-[#041822]/75 text-cyan-200/80 backdrop-blur-md hover:text-white sm:h-auto sm:w-auto sm:p-2"
            title="처음으로"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="hidden shrink-0 rounded-full border border-cyan-400/20 bg-[#041822]/75 p-2 text-cyan-200/80 backdrop-blur-md hover:text-white sm:inline-flex"
            title="steps.json 업로드"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleUploadJson}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-cyan-400/20 bg-[#041822]/75 text-cyan-200/80 backdrop-blur-md hover:text-white sm:h-auto sm:w-auto sm:p-2"
            title="접근성 · 음원 설정"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Classical Sheet-Music Expression Marking (hidden during recording since canvas composites it directly) */}
      {!isCompleted && !activeAmazingGraceLyric && !isRecording && (
        <div className="pointer-events-none fixed inset-x-0 top-[116px] z-10 flex flex-col items-center px-4 text-center transition-all duration-700 sm:top-16">
          <div className="flex items-center gap-3.5">
            <span
              className={`h-px w-8 bg-gradient-to-r from-transparent transition-colors duration-700 ${currentStepIdx === 0
                  ? "to-[#d8c08a]/45"
                  : tempoZone === "fast"
                    ? "to-amber-300/60"
                    : tempoZone === "slow"
                      ? "to-indigo-300/55"
                      : "to-cyan-200/40"
                }`}
            />
            <span
              className={`font-recital text-xs italic tracking-[0.26em] transition-colors duration-700 sm:text-sm ${currentStepIdx === 0
                  ? "text-[#d8c08a]/80"
                  : tempoZone === "fast"
                    ? "text-amber-200/90"
                    : tempoZone === "slow"
                      ? "text-indigo-200/85"
                      : "text-cyan-100/70"
                }`}
            >
              {currentStepIdx === 0
                ? "Prelude"
                : tempoZone === "fast"
                  ? "Allegro"
                  : tempoZone === "slow"
                    ? "Adagio"
                    : "Moderato"}
            </span>
            <span
              className={`h-px w-8 bg-gradient-to-l from-transparent transition-colors duration-700 ${currentStepIdx === 0
                  ? "to-[#d8c08a]/45"
                  : tempoZone === "fast"
                    ? "to-amber-300/60"
                    : tempoZone === "slow"
                      ? "to-indigo-300/55"
                      : "to-cyan-200/40"
                }`}
            />
          </div>
          <p
            className={`font-recital mt-1 text-sm tracking-wide transition-colors duration-700 sm:text-[15px] ${currentStepIdx === 0
                ? "text-[#e8dec8]/78"
                : tempoZone === "fast"
                  ? "text-[#f5dbb0]/92"
                  : tempoZone === "slow"
                    ? "text-[#cedaf6]/88"
                    : "text-[#d8eaee]/75"
              }`}
          >
            {currentStepIdx === 0 ? (
              <>
                <span className="sm:hidden">화면을 눌러 첫 음을 열어보세요</span>
                <span className="hidden sm:inline">아무 키나 화면을 눌러 첫 음을 열어보세요</span>
              </>
            ) : tempoZone === "fast" ? (
              "경쾌하고 생동감 있게 이어 쳐보세요"
            ) : tempoZone === "slow" ? (
              "여운을 느끼며 천천히 숨을 골라보세요"
            ) : (
              "편안한 정박으로 이어가 보세요"
            )}
          </p>
        </div>
      )}

      {/* Settings Popover */}
      {showSettings && (
        <div
          data-hud="true"
          className="fixed right-3 top-[116px] z-30 w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-cyan-400/20 bg-[#041620]/95 p-4 text-xs shadow-2xl backdrop-blur-xl sm:right-6 sm:top-16"
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="font-semibold text-white">접근성 · 연주 설정</span>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="text-cyan-200/70 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3.5">
            <div>
              <div className="mb-1 flex justify-between text-cyan-100/85">
                <span>연타 방어 (Adaptive Debounce)</span>
                <span className="font-mono text-lime-300">{cooldownMs}ms</span>
              </div>
              <input
                type="range"
                min={50}
                max={350}
                step={10}
                value={cooldownMs}
                onChange={(e) => setCooldownMs(Number(e.target.value))}
                className="w-full accent-lime-300"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-cyan-100/85">
                <span>가장자리 안전 영역 (Edge Safe Zone)</span>
                <span className="font-mono text-lime-300">{edgeSafeZonePx}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={72}
                step={4}
                value={edgeSafeZonePx}
                onChange={(e) => setEdgeSafeZonePx(Number(e.target.value))}
                className="w-full accent-lime-300"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-cyan-400/15 bg-[#062230]/70 px-3 py-2 text-cyan-100/90">
              <div>
                <div className="font-medium text-white">스마트 박자 쿠션</div>
                <div className="text-[11px] text-cyan-200/65">
                  긴 음 직후 빠른 연타를 최적 박자에 자동 정렬
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSmartRhythmEnabled((v) => !v)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${smartRhythmEnabled
                    ? "bg-[#d8c08a] text-[#090e12]"
                    : "border border-cyan-400/30 text-cyan-200/70"
                  }`}
              >
                {smartRhythmEnabled ? "켜짐" : "꺼짐"}
              </button>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-cyan-400/15 bg-[#062230]/70 px-3 py-2 text-cyan-100/85">
              <Volume2 className="h-4 w-4 text-lime-300" />
              <span>
                {sampleProgress.loaded >= sampleProgress.total
                  ? "Salamander 그랜드 피아노 음원 준비됨"
                  : audioReady
                    ? `피아노 음원 로딩 (${sampleProgress.loaded}/${sampleProgress.total})`
                    : `음원 사전 로딩 중 (${sampleProgress.loaded}/${sampleProgress.total})`}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Classical Concert-Hall Curtain Call (buttons stay interactive; text deferred to canvas while recording) */}
      {isCompleted && showFinaleCard && !isRecording && (
        <div
          data-hud="true"
          className="animate-recital-reveal fixed inset-x-0 bottom-0 z-30 flex flex-col items-center justify-end bg-gradient-to-t from-[#030608]/95 via-[#04090d]/82 to-transparent px-6 pb-10 pt-24 text-center sm:pb-14 sm:pt-32"
        >
          <div className="w-full max-w-2xl">
            {/* Delicate Concert Program Ornament */}
            <div className="mb-3 flex items-center justify-center gap-4 text-[11px] tracking-[0.38em] text-[#d8c08a]/80 uppercase">
              <span className="h-px w-12 bg-gradient-to-r from-transparent to-[#d8c08a]/55" />
              <span className="font-recital italic tracking-[0.34em]">Fine</span>
              <span className="h-px w-12 bg-gradient-to-l from-transparent to-[#d8c08a]/55" />
            </div>

            {/* Composer */}
            <p className="font-recital text-xs tracking-[0.26em] text-[#d8c08a]/90 uppercase sm:text-sm">
              {activeSongMeta.composer}
            </p>

            {/* Piece Title */}
            <h2 className="font-recital mt-2 text-3xl font-normal tracking-wide text-[#f6efe2] sm:text-5xl">
              {activeSongMeta.title}
            </h2>

            {/* Quiet Recital Closing Line */}
            <p className="font-recital mt-3 text-sm text-[#e8dec8]/70 sm:text-base">
              오늘의 연주가 아름답게 마무리되었습니다
            </p>

            {/* Program Note Metadata (hairline dividers, no pill boxes) */}
            <div className="mt-6 flex items-center justify-center gap-5 text-xs tracking-wider text-[#d8c08a]/75 sm:text-sm">
              <span>
                연주 시간{" "}
                <strong className="ml-1 font-medium text-[#f3ead3]">
                  {formatDurationKorean(finaleStats.elapsedSec)}
                </strong>
              </span>
              <span className="h-3.5 w-px bg-[#d8c08a]/30" />
              <span>
                완주한 음표{" "}
                <strong className="ml-1 font-medium text-[#f3ead3]">
                  {finaleStats.steps}음
                </strong>
              </span>
            </div>

            {/* Large, Accessible Concert-Hall Stage Controls (min 56px height, wide spacing) */}
            <div className="mx-auto mt-8 flex max-w-md flex-col items-stretch justify-center gap-3.5 sm:flex-row">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2.5 rounded-full border border-[#d8c08a]/40 bg-[#0b141a]/60 px-6 text-sm font-medium tracking-wide text-[#f3ead3] backdrop-blur-md transition hover:border-[#d8c08a]/75 hover:bg-[#d8c08a]/12"
              >
                <RotateCcw className="h-4 w-4 text-[#d8c08a]" />
                <span>다시 연주하기</span>
              </button>
              <button
                type="button"
                onClick={handleNextSong}
                className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2.5 rounded-full bg-[#d8c08a] px-6 text-sm font-semibold tracking-wide text-[#090e12] shadow-[0_8px_28px_rgba(216,192,138,0.18)] transition hover:bg-[#e5d1a1]"
              >
                <SkipForward className="h-4 w-4" />
                <span>다음 곡 연주하기</span>
              </button>
            </div>

            {recordedVideo && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={() => triggerDownloadUrl(recordedVideo.url, recordedVideo.filename)}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#d8c08a]/45 bg-[#d8c08a]/15 px-6 text-sm font-medium tracking-wide text-[#f6efe2] backdrop-blur-md transition hover:bg-[#d8c08a]/25"
                >
                  <Download className="h-4 w-4 text-[#d8c08a]" />
                  <span>방금 연주 영상 다시 저장하기</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Concert-Hall Sing-Along Lyrics (deferred to canvas while recording so lyrics appear in the saved video!) */}
      {activeAmazingGraceLyric && !isRecording && (
        <div className="pointer-events-none fixed inset-x-0 top-[116px] z-10 flex flex-col items-center px-6 text-center transition-all duration-500 sm:top-[72px]">
          <p className="font-recital text-2xl font-normal tracking-wider drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)] sm:text-4xl">
            <span className="text-[#f7ecd2]">{activeAmazingGraceLyric.sung}</span>
            <span className="text-[#d4e2e8]/55">{activeAmazingGraceLyric.rest}</span>
          </p>
          {activeAmazingGraceLyric.nextLine && (
            <p className="font-recital mt-1.5 text-sm tracking-wide text-[#dce8ee]/62 sm:text-base">
              {activeAmazingGraceLyric.nextLine}
            </p>
          )}
        </div>
      )}

      {/* Minimal Bottom Song Label (quietly sits below the Live Mini-Score during play) */}
      {!isCompleted && !isRecording && (
        <footer className="pointer-events-none fixed inset-x-0 bottom-3 z-10 flex items-center justify-center px-4">
          <div className="inline-flex items-center gap-2 text-[11px] text-cyan-100/72">
            <Music className="h-3 w-3 text-lime-300/80" />
            <span>{loadingSong ? "악보 불러오는 중..." : activeSongLabel}</span>
            <span className="font-mono text-cyan-200/58">
              · {Math.min(100, Math.round((currentStepIdx / Math.max(1, totalSteps)) * 100))}%
            </span>
          </div>
        </footer>
      )}
    </div>
  );
};
