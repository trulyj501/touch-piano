import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Music,
  Pause,
  Play,
  RotateCcw,
  Settings,
  SkipForward,
  Upload,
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
  getHappyBirthdayPartPayload,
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
  const [visualTheme, setVisualTheme] = useState<
    | "concert"
    | "pipes"
    | "vinyl"
    | "vinyl_3d"
    | "rhythm_lane"
    | "rhythm_3d"
    | "harp"
    | "vibraphone"
    | "guitar"
    | "brass"
    | "drums"
    | "drums_3d"
    | "strings_bow"
  >("vinyl");
  const visualThemeRef = useRef<
    | "concert"
    | "pipes"
    | "vinyl"
    | "vinyl_3d"
    | "rhythm_lane"
    | "rhythm_3d"
    | "harp"
    | "vibraphone"
    | "guitar"
    | "brass"
    | "drums"
    | "drums_3d"
    | "strings_bow"
  >("vinyl");
  const [soundMode, setSoundMode] = useState<InstrumentSoundMode>("piano");
  const [instrumentLoading, setInstrumentLoading] = useState(false);
  const vinylSpriteRef = useRef<HTMLCanvasElement | null>(null);
  const vinyl3dDeckImgRef = useRef<HTMLImageElement | null>(null);
  const vinyl3dDiscImgRef = useRef<HTMLImageElement | null>(null);
  const piano3dDockImgRef = useRef<HTMLImageElement | null>(null);
  const drums3dDockImgRef = useRef<HTMLImageElement | null>(null);
  const [payload, setPayload] = useState<BalladStepsPayload>(BUILTIN_SONGS[0].payload);
  const [loadingSong, setLoadingSong] = useState(false);

  const [audioReady, setAudioReady] = useState(false);
  const [prefetchDone, setPrefetchDone] = useState(false);
  const [isUnlockingAudio, setIsUnlockingAudio] = useState(false);
  const [hasEnteredStage, setHasEnteredStage] = useState(false);
  const hasEnteredStageRef = useRef(false);
  hasEnteredStageRef.current = hasEnteredStage;
  const [sampleProgress, setSampleProgress] = useState({ loaded: 0, total: 26 });
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [tempoZone, setTempoZone] = useState<"slow" | "steady" | "fast">("steady");
  const tempoZoneRef = useRef<"slow" | "steady" | "fast">("steady");
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const isAutoPlayingRef = useRef(false);
  isAutoPlayingRef.current = isAutoPlaying;
  const stageOverlayRef = useRef<{
    activeSongMeta: { composer: string; title: string };
    activeAmazingGraceLyric: {
      isPrelude: boolean;
      sung: string;
      rest: string;
      nextLine: string | null;
    } | null;
  }>({
    activeSongMeta: { composer: "", title: "" },
    activeAmazingGraceLyric: null,
  });
  const [showSettings, setShowSettings] = useState(false);
  const [edgeSafeZonePx, setEdgeSafeZonePx] = useState(0);
  const [showPipesGuideLine, setShowPipesGuideLine] = useState(false);
  const showPipesGuideLineRef = useRef(false);
  showPipesGuideLineRef.current = showPipesGuideLine;

  // Finale / Completion state
  const [isCompleted, setIsCompleted] = useState(false);
  const [showFinaleCard, setShowFinaleCard] = useState(false);
  const [finaleStats, setFinaleStats] = useState<{ elapsedSec: number; steps: number }>({
    elapsedSec: 0,
    steps: 0,
  });
  const finaleTimerRef = useRef<number | null>(null);
  const playStartedAtRef = useRef<number | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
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
    vinylArmBounce: 0,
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
        st.vinylArmBounce = 1;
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
            if (nv.midi >= 0 && nv.midi < 128 && visualThemeRef.current !== "rhythm_lane") {
              st.pianoKeyGlow[nv.midi] = Math.max(st.pianoKeyGlow[nv.midi], 0.82);
              st.pianoKeyColor[nv.midi] = "122, 212, 236";
            }
          }
        }
      },
    });
  }

  useEffect(() => {
    void engineRef.current
      ?.prefetchSalamanderSamples(undefined, (loaded, total) => {
        setSampleProgress({ loaded, total });
      })
      .finally(() => {
        setPrefetchDone(true);
      });

    // Preload Blender Cycles 2.5D Turntable assets (works on both localhost and GitHub Pages base URL)
    const base =
      (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "./";
    const deckImg = new Image();
    deckImg.src = `${base}assets/turntable-3d-deck.jpg`;
    vinyl3dDeckImgRef.current = deckImg;

    const discImg = new Image();
    discImg.src = `${base}assets/turntable-3d-vinyl.jpg`;
    vinyl3dDiscImgRef.current = discImg;

    const pianoImg = new Image();
    pianoImg.src = `${base}assets/piano-3d-dock.jpg`;
    piano3dDockImgRef.current = pianoImg;

    const drumsImg = new Image();
    drumsImg.src = `${base}assets/drums-3d-dock.jpg`;
    drums3dDockImgRef.current = drumsImg;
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

    // For Happy Birthday 4-piece ensemble, swap to the dedicated instrument part (same 50-step timeline)
    if (selectedSongId === "mp_happy_birthday_jazz") {
      stopAutoPlay();
      const partPayload = getHappyBirthdayPartPayload(soundMode);
      setPayload(partPayload);
      setCurrentStepIdx(0);
      rebuildVisualScore(partPayload);
      eng.loadPayload(partPayload, {
        loop: false,
      });
    }
  }, [soundMode]);

  useEffect(() => {
    if (selectedSongId === "custom") return;
    stopAutoPlay();

    const builtin = BUILTIN_SONGS.find((s) => s.id === selectedSongId);
    if (builtin) {
      const nextPayload =
        selectedSongId === "mp_happy_birthday_jazz"
          ? getHappyBirthdayPartPayload(soundMode)
          : builtin.payload;
      setPayload(nextPayload);
      setCustomTitle(null);
      setCurrentStepIdx(0);
      rebuildVisualScore(nextPayload);
      engineRef.current?.loadPayload(nextPayload, {
        loop: false,
      });
      return;
    }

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
    engineRef.current?.updateGuard({ edgeSafeZonePx });
    if (visualTheme === "pipes") {
      const st = perfRef.current;
      const safeIdx = Math.min(
        Math.max(0, st.bunchPositions.length - 1),
        st.nextTargetBunchIndex,
      );
      st.pipeCamPos = st.bunchPositions[safeIdx] ?? st.camAtPixel;
      st.pipeGlideActive = false;
    }
  }, [edgeSafeZonePx, visualTheme]);

  // 전역 포인터 해제 감지 (화면 밖으로 미끄러지거나 포커스를 잃어도 단일 터치 잠금이 걸리지 않도록 보호)
  useEffect(() => {
    const onGlobalPointerRelease = (e: PointerEvent) => {
      engineRef.current?.handlePointerUp(e.pointerId);
    };
    const onWindowBlur = () => {
      engineRef.current?.clearActivePointers();
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        engineRef.current?.clearActivePointers();
      }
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
      engineRef.current?.stopAll(80);
    };
  }, []);

  // Any non-modifier key plays next note; disabled during completion finale or before entering stage
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!hasEnteredStageRef.current) {
        if (e.code === "Space" || e.code === "Enter") {
          e.preventDefault();
          void handleEnterStageRef.current();
        }
        return;
      }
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
      // 12-note phrase window so a single held half-note/rest never causes abrupt Adagio <-> Moderato flips
      const start = Math.max(0, i - 3);
      const end = Math.min(rawStepDts.length, i + 9);
      let sum = 0;
      for (let k = start; k < end; k += 1) {
        sum += Math.min(950, rawStepDts[k]);
      }
      return sum / Math.max(1, end - start);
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
      const pipeK = st.followerAutoCam ? 0.026 : 0.022;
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
      const isVinyl3dTheme = currentTheme === "vinyl_3d";
      const isRhythmLaneTheme = currentTheme === "rhythm_lane";
      const isRhythm3dTheme = currentTheme === "rhythm_3d";
      const isHarpTheme = currentTheme === "harp";
      const isVibraphoneTheme = currentTheme === "vibraphone";
      const isGuitarTheme = currentTheme === "guitar";
      const isBrassTheme = currentTheme === "brass";
      const isDrumsTheme = currentTheme === "drums";
      const isDrums3dTheme = currentTheme === "drums_3d";
      const isStringsBowTheme = currentTheme === "strings_bow";
      const isInstrumentStageTheme =
        isVinyl3dTheme ||
        isRhythmLaneTheme ||
        isRhythm3dTheme ||
        isHarpTheme ||
        isVibraphoneTheme ||
        isGuitarTheme ||
        isBrassTheme ||
        isDrumsTheme ||
        isDrums3dTheme ||
        isStringsBowTheme;
      const isPipesTheme = currentTheme === "pipes";
      const isConcertTheme = currentTheme === "concert";

      // Shared helper for Turntable lounge backdrop + tempo lighting UNDERNEATH instrument visuals
      const drawLoungeBackdrop = () => {
        const bgGrad = ctx.createRadialGradient(
          w * 0.5,
          h * 0.55,
          20,
          w * 0.5,
          h * 0.55,
          Math.max(w, h) * 0.78,
        );
        bgGrad.addColorStop(0, "#191124");
        bgGrad.addColorStop(0.55, "#0d0814");
        bgGrad.addColorStop(1, "#050408");
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        if (fastMood > 0.01) {
          ctx.fillStyle = `rgba(54, 18, 16, ${0.46 * fastMood})`;
          ctx.fillRect(0, 0, w, h);
          const fg = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
          fg.addColorStop(0, `rgba(204, 82, 48, ${0.44 * fastMood})`);
          fg.addColorStop(0.5, `rgba(218, 140, 48, ${0.26 * fastMood})`);
          fg.addColorStop(1, "rgba(24, 8, 8, 0)");
          ctx.fillStyle = fg;
          ctx.fillRect(0, 0, w, h);
        }
        if (slowMood > 0.01) {
          ctx.fillStyle = `rgba(10, 16, 46, ${0.46 * slowMood})`;
          ctx.fillRect(0, 0, w, h);
          const sg = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.45, Math.max(w, h) * 0.76);
          sg.addColorStop(0, `rgba(42, 68, 152, ${0.46 * slowMood})`);
          sg.addColorStop(0.55, `rgba(22, 36, 94, ${0.28 * slowMood})`);
          sg.addColorStop(1, "rgba(6, 10, 28, 0)");
          ctx.fillStyle = sg;
          ctx.fillRect(0, 0, w, h);
        }
      };

      // Shared helper for Recital Bar vertical pill-bar Finale Tapestry at 100% completion
      const drawRecitalFinaleTapestry = (isMob: boolean) => {
        if (!st.isCompleted || finaleExpand <= 0.01 || st.miniDots.length === 0) return;
        const marginX = w * (isMob ? 0.08 - finaleExpand * 0.02 : 0.14 - finaleExpand * 0.03);
        const scoreW = w - marginX * 2;
        const finaleTop = isMob ? h * 0.12 : h * 0.14;
        const finaleH = isMob ? h * 0.2 : h * 0.27;
        const stepCount = Math.max(1, st.bunchPositions.length);
        const avgGapPx = scoreW / stepCount;
        const mobileMiniBarW = Math.max(1.1, Math.min(1.9, avgGapPx * 0.42));
        const mobileFinaleBarW = Math.max(1.4, Math.min(2.6, avgGapPx * 0.44));
        const barW = isMob
          ? mobileMiniBarW + finaleExpand * (mobileFinaleBarW - mobileMiniBarW)
          : 2.6 + finaleExpand * 2.4;
        const baseBarH = isMob ? 6.0 + finaleExpand * 4.5 : 7.5 + finaleExpand * 12;

        ctx.save();
        if (!isMob) ctx.globalCompositeOperation = "screen";
        for (const d of st.miniDots) {
          const dx = marginX + d.normX * scoreW;
          const dy = finaleTop + d.normY * finaleH;
          const bh = baseBarH * (d.radius > 2.3 ? 1.18 : 0.96);
          const [cr, cg, cb] = PARLIAMENT_NOTES[d.tintIndex];
          const sr = Math.min(244, cr + 34);
          const sg = Math.min(234, cg + 34);
          const sb = Math.min(220, cb + 26);
          const shimmer =
            ((isMob ? 0.74 : 0.62) + 0.18 * Math.sin(now * 0.0016 + d.normX * 7)) * finaleExpand;
          const mix = 0.22 + finaleExpand * 0.36;
          const rr = Math.min(255, Math.round(sr * (1 - mix) + 244 * mix));
          const gg = Math.min(255, Math.round(sg * (1 - mix) + 224 * mix));
          const bb = Math.min(255, Math.round(sb * (1 - mix) + 174 * mix));
          ctx.globalAlpha = shimmer;
          ctx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
          ctx.beginPath();
          ctx.roundRect(dx - barW * 0.5, dy - bh * 0.5, barW, bh, barW * 0.5);
          ctx.fill();
        }
        ctx.restore();
      };

      // Shared helper: Falling flat-matte note ribbons above ANY instrument dock (1:1 column alignment + zero flash!)
      const drawInstrumentFallingNotes = (
        laneLeft: number,
        laneW: number,
        topY: number,
        judgeY: number,
        isMob: boolean,
        getColRect: (midi: number) => { x: number; w: number; id: number; narrow?: boolean } | null,
      ) => {
        const laneH = Math.max(150, judgeY - topY);
        const laneCam = st.pipeCamPos;
        const nextTargetC =
          st.bunchPositions[
            Math.min(st.nextTargetBunchIndex, Math.max(0, st.bunchPositions.length - 1))
          ] ?? laneCam;
        const isArrived = !st.isCompleted && Math.abs(nextTargetC - laneCam) < 0.015;

        ctx.save();
        ctx.beginPath();
        ctx.rect(laneLeft - 6, topY, laneW + 12, laneH + 8);
        ctx.clip();

        if (!st.isCompleted && st.notes.length > 0) {
          const visibleSpanC = 0.28;
          const seenInBunch = new Set<number>();

          for (let i = st.notes.length - 1; i >= 0; i -= 1) {
            const nv = st.notes[i];
            if (nv.isFollower) continue;
            const cPos = st.bunchPositions[nv.bunchIndex] ?? nv.curX;
            const distC = cPos - laneCam;
            if (distC < -0.04 || distC > visibleSpanC) continue;

            const col = getColRect(nv.midi);
            if (!col) continue;
            const dedupeKey = nv.bunchIndex * 64 + col.id;
            if (seenInBunch.has(dedupeKey)) continue;
            seenInBunch.add(dedupeKey);

            const normDist = distC / visibleSpanC;
            const noteBottomY = judgeY - normDist * laneH;
            const isNext = nv.bunchIndex === st.nextTargetBunchIndex;
            const durRatio = Math.max(0, Math.min(1, (nv.durationMs - 220) / 700));
            const noteH = (isMob ? 22 : 30) + durRatio * (isMob ? 22 : 32);
            const noteTopY = noteBottomY - noteH;
            if (noteTopY > judgeY) continue;

            const nw = col.narrow
              ? Math.max(8, col.w * 0.78)
              : Math.max(12, Math.min(col.w * 0.68, isMob ? 48 : 68));
            const nx = col.x + (col.w - nw) * 0.5;
            const fadeTop = Math.min(1, Math.pow(Math.max(0, 1 - Math.max(0, normDist)), 0.6) * 2.1);
            const fadeOut = distC < 0 ? Math.max(0, 1 + distC / 0.04) : 1;
            const r = Math.min(7, nw * 0.48);

            ctx.fillStyle =
              isNext && isArrived
                ? `rgba(248, 244, 255, ${fadeTop * fadeOut})`
                : `rgba(198, 186, 226, ${fadeTop * fadeOut * 0.92})`;
            ctx.beginPath();
            ctx.roundRect(nx, noteTopY, nw, noteH, r);
            ctx.fill();
          }
        }
        ctx.restore();

        // Steady Hairline Judgment Rail separating falling score from the instrument below
        ctx.save();
        ctx.globalAlpha = Math.max(0.15, 1 - finaleExpand * 0.78);
        ctx.strokeStyle = "rgba(198, 186, 224, 0.56)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(laneLeft, judgeY);
        ctx.lineTo(laneLeft + laneW, judgeY);
        ctx.stroke();
        ctx.restore();
      };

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
        st.vinylArmBounce *= Math.pow(0.86, dt * 0.0625);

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
        const armAngle =
          (st.isCompleted ? 1.82 : 2.02 + progressRatio * 0.34) - st.vinylArmBounce * 0.026;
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

        // Bottom Turntable Vertical Rhythm ("장단") Bars — 1 clean vertical bar per step synced 1:1
        if (!st.isCompleted && st.pipeBars.length > 0) {
          const isMobile = w < 640;
          const marginX = w * (isMobile ? 0.08 : 0.14);
          const scoreW = w - marginX * 2;
          const lineY = h - 50;
          const totalBars = st.pipeBars.length;
          const maxWorldC = Math.max(0.001, st.bunchPositions[st.bunchPositions.length - 1] ?? 1);
          const avgGap = scoreW / Math.max(1, totalBars);
          const bw = Math.max(1.6, Math.min(isMobile ? 2.8 : 4.0, avgGap * 0.56));

          ctx.save();
          for (let i = 0; i < totalBars; i += 1) {
            const pb = st.pipeBars[i];
            const cStart = st.bunchPositions[pb.bunchIndex] ?? 0;
            const cNext =
              i + 1 < totalBars
                ? (st.bunchPositions[st.pipeBars[i + 1].bunchIndex] ?? maxWorldC)
                : maxWorldC;
            const bx = marginX + (cStart / maxWorldC) * scoreW - bw * 0.5;

            // Rhythm length ("장단") expressed as clean vertical bar height: short beat = short bar, long/held beat = tall bar
            const stepDtRatio =
              i + 1 < totalBars
                ? Math.max(0, Math.min(1, ((cNext - cStart) / Math.max(0.001, maxWorldC / totalBars) - 0.5) / 1.4))
                : 0.9;
            const durRatio = Math.max(0, Math.min(1, (pb.durationMs - 220) / 700));
            const lengthFactor = Math.max(stepDtRatio, durRatio * 0.85);

            const played = pb.bunchIndex < st.nextTargetBunchIndex;
            const isNext = pb.bunchIndex === st.nextTargetBunchIndex;
            const bh = 7 + lengthFactor * 18 + (isNext ? 4 : 0);

            ctx.fillStyle = isNext
              ? "rgba(255, 228, 152, 0.98)"
              : played
                ? "rgba(232, 186, 102, 0.88)"
                : "rgba(148, 132, 174, 0.34)";
            ctx.beginPath();
            ctx.roundRect(bx, lineY - bh * 0.5, bw, bh, bw * 0.5);
            ctx.fill();
          }
          ctx.restore();
        }
      } else if (isVinyl3dTheme) {
        // 💎 Blender Cycles 2.5D 턴테이블 (실사 3D 월넛·브러시드 메탈 데크 + 60fps 회전 3D 바이닐 + 실시간 톤암/음표!)
        ctx.fillStyle = "#050408";
        ctx.fillRect(0, 0, w, h);

        // Subtle tempo-reactive studio backdrop glow behind the 3D deck
        if (fastMood > 0.01) {
          const fg = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
          fg.addColorStop(0, `rgba(184, 78, 42, ${0.28 * fastMood})`);
          fg.addColorStop(1, "rgba(5, 4, 8, 0)");
          ctx.fillStyle = fg;
          ctx.fillRect(0, 0, w, h);
        }
        if (slowMood > 0.01) {
          const sg = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
          sg.addColorStop(0, `rgba(36, 58, 128, ${0.3 * slowMood})`);
          sg.addColorStop(1, "rgba(5, 4, 8, 0)");
          ctx.fillStyle = sg;
          ctx.fillRect(0, 0, w, h);
        }

        const baseSpin = st.isCompleted ? 0.00008 : 0.00032;
        st.vinylAngle = (st.vinylAngle + (baseSpin + st.vinylBoost) * dt) % (Math.PI * 2);
        st.vinylBoost *= Math.pow(0.955, dt * 0.0625);
        st.vinylGlow *= Math.pow(0.93, dt * 0.0625);
        st.vinylArmBounce *= Math.pow(0.85, dt * 0.0625);

        const isMobile = w < 640;
        const hasTopLyrics = Boolean(
          stageOverlayRef.current.activeAmazingGraceLyric && !st.isCompleted,
        );
        const topSafe = hasTopLyrics ? 174 : 114;
        const bottomSafe = 86;
        const availH = Math.max(240, h - topSafe - bottomSafe);
        const cx = w * 0.5;
        const cy = topSafe + availH * 0.5;
        // Deck chassis occupies ~81% width × 64% height of the 1:1 3D render
        const deckSize = Math.min(w * (isMobile ? 1.12 : 0.88), availH * 1.48, isMobile ? 480 : 780);
        const platterR = deckSize * 0.252;

        const stageFade = 1 - finaleExpand * 0.72;
        ctx.save();
        ctx.globalAlpha = Math.max(0.22, stageFade);

        // 1) Draw the photorealistic 3D Blender Turntable Deck plinth
        const deckImg = vinyl3dDeckImgRef.current;
        if (deckImg && deckImg.complete && deckImg.naturalWidth > 0) {
          ctx.drawImage(deckImg, cx - deckSize * 0.5, cy - deckSize * 0.5, deckSize, deckSize);
        }

        // Warm reactive vacuum-tube ambient pulse at top-left bulb (20.4%, 29.6% of deck image)
        const tubeX = cx - deckSize * 0.296;
        const tubeY = cy - deckSize * 0.204;
        const tubeGlowR = deckSize * (0.065 + st.vinylGlow * 0.045);
        const tubeGrad = ctx.createRadialGradient(tubeX, tubeY, 2, tubeX, tubeY, tubeGlowR);
        tubeGrad.addColorStop(0, `rgba(255, 214, 130, ${0.28 + st.vinylGlow * 0.42})`);
        tubeGrad.addColorStop(1, "rgba(255, 168, 64, 0)");
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = tubeGrad;
        ctx.beginPath();
        ctx.arc(tubeX, tubeY, tubeGlowR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 2) Draw the 60fps Rotating 3D Glossy Vinyl LP snugly inside the brushed champagne-gold platter cavity!
        const discImg = vinyl3dDiscImgRef.current;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, platterR, 0, Math.PI * 2);
        ctx.clip();

        ctx.translate(cx, cy);
        ctx.rotate(st.vinylAngle);
        if (discImg && discImg.complete && discImg.naturalWidth > 0) {
          // Vinyl LP fills ~94.8% of the 1:1 image diameter -> exact 12-inch LP proportion!
          const drawD = (platterR * 2) / 0.948;
          ctx.drawImage(discImg, -drawD * 0.5, -drawD * 0.5, drawD, drawD);
        } else if (vinylSpriteRef.current) {
          ctx.drawImage(vinylSpriteRef.current, -platterR, -platterR, platterR * 2, platterR * 2);
        }

        // Print crisp song title & composer onto the rotating brushed champagne-gold paper label
        const rawTitle = stageOverlayRef.current.activeSongMeta.title;
        const rawComp = stageOverlayRef.current.activeSongMeta.composer;
        const trimLabel = (s: string, maxChars: number) =>
          s.length > maxChars ? `${s.slice(0, maxChars - 1)}…` : s;
        ctx.fillStyle = "rgba(38, 22, 8, 0.84)";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `600 ${Math.max(8, Math.round(platterR * 0.044))}px "Cormorant Garamond", "Gowun Batang", Georgia, serif`;
        ctx.fillText(trimLabel(rawComp, 15), 0, -platterR * 0.16);
        ctx.font = `700 ${Math.max(9, Math.round(platterR * 0.052))}px "Cormorant Garamond", "Gowun Batang", Georgia, serif`;
        ctx.fillText(trimLabel(rawTitle, 13), 0, platterR * 0.16);
        ctx.restore();

        // Crisp polished chrome center spindle pin (non-rotating)
        ctx.fillStyle = "#c8cdd4";
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(3, platterR * 0.022), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(cx - 1, cy - 1, Math.max(1.2, platterR * 0.008), 0, Math.PI * 2);
        ctx.fill();

        // 3) Live Tonearm Geometry anchored dead-center on the 3D gimbal mount (78.4%, 30.6% of deck image)
        const pivotX = cx + deckSize * 0.284;
        const pivotY = cy - deckSize * 0.194;
        const armLen = deckSize * 0.305;
        const armAngle =
          (st.isCompleted ? 1.82 : 1.92 + progressRatio * 0.24) - st.vinylArmBounce * 0.024;
        const tipX = pivotX + Math.cos(armAngle) * armLen;
        const tipY = pivotY + Math.sin(armAngle) * armLen;
        const stylusHitAngle = Math.atan2(tipY - cy, tipX - cx);

        // Luminous Spinning Groove Arcs riding the 3D black vinyl grooves straight into the stylus!
        if (!st.isCompleted) {
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          ctx.translate(cx, cy);
          for (const nv of st.notes) {
            if (nv.isPlayed || nv.isFollower) continue;
            const cDist = nv.curX - st.camAtPixel;
            if (cDist < -0.04 || cDist > 0.72) continue;
            const noteAngle = stylusHitAngle - cDist * 4.2;
            const normPitch = Math.max(0, Math.min(1, (nv.curY - 0.28) / 0.56));
            const grooveR = platterR * (0.38 + normPitch * 0.52);
            const proximity = Math.max(0, 1 - Math.abs(cDist) / 0.72);
            const arcSpan = 0.09 + nv.velocity * 0.09;
            const isNext = nv.bunchIndex === st.nextTargetBunchIndex;

            ctx.strokeStyle = isNext
              ? `rgba(255, 224, 148, ${0.65 + proximity * 0.35})`
              : `rgba(216, 184, 126, ${0.22 + proximity * 0.52})`;
            ctx.lineWidth = isNext ? 4.8 : 2.8;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.arc(0, 0, grooveR, noteAngle - arcSpan * 0.5, noteAngle + arcSpan * 0.5);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Expanding golden soundwave ripples radiating from the stylus contact point
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        for (let i = st.djRipples.length - 1; i >= 0; i -= 1) {
          const rp = st.djRipples[i];
          rp.r += dt * 0.22;
          rp.alpha *= Math.pow(0.925, dt * 0.0625);
          if (rp.alpha < 0.02 || rp.r > platterR * 0.85) {
            st.djRipples.splice(i, 1);
            continue;
          }
          ctx.strokeStyle = `rgba(244, 206, 124, ${rp.alpha * 0.72})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(tipX, tipY, rp.r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();

        // 4) 3D-Shaded Metallic Tonearm with realistic cast shadow onto the brushed gunmetal deck!
        ctx.save();
        // Soft drop shadow beneath tonearm
        ctx.strokeStyle = "rgba(0, 0, 0, 0.52)";
        ctx.lineWidth = Math.max(4, deckSize * 0.009);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(pivotX + 4, pivotY + 8);
        ctx.lineTo(tipX + 4, tipY + 8);
        ctx.stroke();

        // Brushed champagne-silver metallic tonearm tube
        const armGrad = ctx.createLinearGradient(pivotX, pivotY, tipX, tipY);
        armGrad.addColorStop(0, "#d8d0c0");
        armGrad.addColorStop(0.5, "#9c968c");
        armGrad.addColorStop(1, "#e4dcc8");
        ctx.strokeStyle = armGrad;
        ctx.lineWidth = Math.max(3.2, deckSize * 0.0075);
        ctx.beginPath();
        ctx.moveTo(pivotX, pivotY);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();

        // Precision matte-black headshell cartridge angled cleanly along the groove tangent
        ctx.save();
        ctx.translate(tipX, tipY);
        ctx.rotate(armAngle + 0.28);
        ctx.fillStyle = "#18181c";
        ctx.strokeStyle = "rgba(216, 192, 138, 0.55)";
        ctx.lineWidth = 1;
        const hsW = Math.max(14, deckSize * 0.032);
        const hsH = Math.max(7, deckSize * 0.015);
        ctx.beginPath();
        ctx.roundRect(-hsW * 0.5, -hsH * 0.5, hsW, hsH, 3);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Warm amber stylus contact spark
        const sparkR = Math.max(10, platterR * (0.055 + st.vinylGlow * 0.07));
        const sparkGrad = ctx.createRadialGradient(tipX, tipY, 1, tipX, tipY, sparkR);
        sparkGrad.addColorStop(0, `rgba(255, 232, 164, ${0.75 + st.vinylGlow * 0.25})`);
        sparkGrad.addColorStop(1, "rgba(245, 190, 95, 0)");
        ctx.fillStyle = sparkGrad;
        ctx.beginPath();
        ctx.arc(tipX, tipY, sparkR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.restore();

        // 5) Bottom 1:1 Vertical Rhythm ("장단") Bars synced with the 3D turntable
        if (!st.isCompleted && st.pipeBars.length > 0) {
          const marginX = w * (isMobile ? 0.08 : 0.14);
          const scoreW = w - marginX * 2;
          const lineY = h - 50;
          const totalBars = st.pipeBars.length;
          const maxWorldC = Math.max(0.001, st.bunchPositions[st.bunchPositions.length - 1] ?? 1);
          const avgGap = scoreW / Math.max(1, totalBars);
          const bw = Math.max(1.6, Math.min(isMobile ? 2.8 : 4.0, avgGap * 0.56));
          ctx.save();
          for (let i = 0; i < totalBars; i += 1) {
            const pb = st.pipeBars[i];
            const cStart = st.bunchPositions[pb.bunchIndex] ?? 0;
            const cNext =
              i + 1 < totalBars
                ? (st.bunchPositions[st.pipeBars[i + 1].bunchIndex] ?? maxWorldC)
                : maxWorldC;
            const bx = marginX + (cStart / maxWorldC) * scoreW - bw * 0.5;
            const stepDtRatio =
              i + 1 < totalBars
                ? Math.max(0, Math.min(1, ((cNext - cStart) / Math.max(0.001, maxWorldC / totalBars) - 0.5) / 1.4))
                : 0.9;
            const durRatio = Math.max(0, Math.min(1, (pb.durationMs - 220) / 700));
            const lengthFactor = Math.max(stepDtRatio, durRatio * 0.85);
            const played = pb.bunchIndex < st.nextTargetBunchIndex;
            const isNext = pb.bunchIndex === st.nextTargetBunchIndex;
            const bh = 7 + lengthFactor * 18 + (isNext ? 4 : 0);
            ctx.fillStyle = isNext
              ? "rgba(255, 228, 152, 0.98)"
              : played
                ? "rgba(232, 186, 102, 0.88)"
                : "rgba(180, 164, 140, 0.32)";
            ctx.beginPath();
            ctx.roundRect(bx, lineY - bh * 0.5, bw, bh, bw * 0.5);
            ctx.fill();
          }
          ctx.restore();
        }

        drawRecitalFinaleTapestry(isMobile);
      } else if (isRhythm3dTheme) {
        // 💎 Blender Cycles 2.5D 스타인웨이 리듬 건반 (실사 3D 유광 그랜드 피아노 2옥타브 + 1:1 낙하 음표 + 입체 금빛 타건!)
        ctx.fillStyle = "#050408";
        ctx.fillRect(0, 0, w, h);

        // Subtle tempo-reactive studio backdrop glow above the piano
        if (fastMood > 0.01) {
          const fg = ctx.createRadialGradient(w * 0.5, h * 0.35, 30, w * 0.5, h * 0.4, Math.max(w, h) * 0.7);
          fg.addColorStop(0, `rgba(184, 78, 42, ${0.26 * fastMood})`);
          fg.addColorStop(1, "rgba(5, 4, 8, 0)");
          ctx.fillStyle = fg;
          ctx.fillRect(0, 0, w, h);
        }
        if (slowMood > 0.01) {
          const sg = ctx.createRadialGradient(w * 0.5, h * 0.35, 30, w * 0.5, h * 0.4, Math.max(w, h) * 0.7);
          sg.addColorStop(0, `rgba(36, 58, 128, ${0.28 * slowMood})`);
          sg.addColorStop(1, "rgba(5, 4, 8, 0)");
          ctx.fillStyle = sg;
          ctx.fillRect(0, 0, w, h);
        }

        const isMobile = w < 640;
        const hasTopLyrics = Boolean(
          stageOverlayRef.current.activeAmazingGraceLyric && !st.isCompleted,
        );
        const topY = hasTopLyrics ? Math.max(198, h * 0.25) : Math.max(142, h * 0.18);
        const dockBottomMargin = 38;

        // Crop piano-3d-dock.jpg from fallboard (y=28%) to bottom (y=100%) -> aspect ratio ~ 16 / (9 * 0.72) = 2.47
        const imgAspect = 16 / (9 * 0.72);
        const maxDockW = Math.min(w - (isMobile ? 8 : 64), isMobile ? 540 : 860);
        const maxDockH = Math.min(h * (isMobile ? 0.3 : 0.34), isMobile ? 210 : 280);
        const dockW = Math.min(maxDockW, maxDockH * imgAspect);
        const dockH = dockW / imgAspect;
        const dockLeft = (w - dockW) * 0.5;
        const dockTop = h - dockH - dockBottomMargin;

        // Inside the cropped image (srcY 0.28..1.0):
        // - White keys span x: 11.4% .. 93.4% of dockW
        // - Burgundy felt line sits at (0.395 - 0.28) / 0.72 = 16.0% of dockH
        // - White keys end at (0.948 - 0.28) / 0.72 = 92.8% of dockH
        // - Black keys end at (0.745 - 0.28) / 0.72 = 64.6% of dockH
        const keysLeft = dockLeft + dockW * 0.114;
        const keysW = dockW * 0.82;
        const feltY = dockTop + dockH * 0.158;
        const keysTopY = dockTop + dockH * 0.165;
        const keysBotY = dockTop + dockH * 0.928;
        const blackBotY = dockTop + dockH * 0.646;
        const whiteKeyH = keysBotY - keysTopY;
        const blackKeyH = blackBotY - keysTopY;
        const judgeY = feltY;

        const whiteKeyCount = 14;
        const whiteKeyW = keysW / whiteKeyCount;
        const blackKeyW = whiteKeyW * 0.56;
        const whiteSemi24 = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23];
        const blackSlots24 = [0, 1, 3, 4, 5, 7, 8, 10, 11, 12];
        const blackSemi24 = [1, 3, 6, 8, 10, 13, 15, 18, 20, 22];

        const midiToKeyIdx24 = (midi: number): number => {
          let m = midi;
          while (m < 48) m += 12;
          while (m > 71) m -= 12;
          return m - 48;
        };

        const keyRect24 = new Array<{ x: number; w: number; isBlack: boolean }>(24);
        for (let k = 0; k < whiteKeyCount; k += 1) {
          keyRect24[whiteSemi24[k]] = {
            x: keysLeft + k * whiteKeyW,
            w: whiteKeyW,
            isBlack: false,
          };
        }
        for (let b = 0; b < blackSlots24.length; b += 1) {
          const slot = blackSlots24[b];
          keyRect24[blackSemi24[b]] = {
            x: keysLeft + (slot + 1) * whiteKeyW - blackKeyW * 0.5,
            w: blackKeyW,
            isBlack: true,
          };
        }

        // Whisper-thin vertical column guides fading smoothly into the dark studio sky
        const colLineGrad = ctx.createLinearGradient(0, topY, 0, judgeY);
        colLineGrad.addColorStop(0, "rgba(216, 192, 138, 0)");
        colLineGrad.addColorStop(0.6, "rgba(216, 192, 138, 0.04)");
        colLineGrad.addColorStop(1, "rgba(216, 192, 138, 0.1)");
        ctx.strokeStyle = colLineGrad;
        ctx.lineWidth = 1;
        for (let k = 1; k < whiteKeyCount; k += 1) {
          const vx = keysLeft + k * whiteKeyW;
          ctx.beginPath();
          ctx.moveTo(vx, topY);
          ctx.lineTo(vx, judgeY);
          ctx.stroke();
        }

        // 1) Falling Note Ribbons aligned 1:1 with the photorealistic 3D Steinway keys!
        drawInstrumentFallingNotes(keysLeft, keysW, topY, judgeY, isMobile, (midi) => {
          const kIdx = midiToKeyIdx24(midi);
          const kr = keyRect24[kIdx];
          if (!kr) return null;
          return { x: kr.x, w: kr.w, id: kIdx, narrow: kr.isBlack };
        });

        // 2) Compute held / decaying key glow for all 24 keys (same 1:1 sync logic)
        const laneCam = st.pipeCamPos;
        const nextTargetC =
          st.bunchPositions[
            Math.min(st.nextTargetBunchIndex, Math.max(0, st.bunchPositions.length - 1))
          ] ?? laneCam;
        const isNoteArrived = !st.isCompleted && Math.abs(nextTargetC - laneCam) < 0.015;

        const lastPlayedIdx = st.nextTargetBunchIndex - 1;
        const lastPlayedKeys = new Set<number>();
        const nextTargetKeys = new Set<number>();
        if (!st.isCompleted) {
          for (const nv of st.notes) {
            if (nv.isFollower) continue;
            if (nv.bunchIndex === lastPlayedIdx) lastPlayedKeys.add(midiToKeyIdx24(nv.midi));
            else if (nv.bunchIndex === st.nextTargetBunchIndex) nextTargetKeys.add(midiToKeyIdx24(nv.midi));
          }
        }
        const heldKeys = new Set<number>();
        for (const kIdx of lastPlayedKeys) {
          if (!isNoteArrived || nextTargetKeys.has(kIdx)) heldKeys.add(kIdx);
        }

        const keyGlow24 = new Array<number>(24).fill(0);
        const keyDecay = Math.pow(0.89, dt * 0.0625);
        for (let m = 0; m < 128; m += 1) {
          const kIdx = midiToKeyIdx24(m);
          if (heldKeys.has(kIdx)) {
            if (st.pianoKeyGlow[m] > 0.01) st.pianoKeyGlow[m] = 1;
          } else if (st.pianoKeyGlow[m] > 0.005) {
            st.pianoKeyGlow[m] *= keyDecay;
          } else {
            st.pianoKeyGlow[m] = 0;
          }
          if (st.pianoKeyGlow[m] > keyGlow24[kIdx]) keyGlow24[kIdx] = st.pianoKeyGlow[m];
        }
        for (const kIdx of heldKeys) keyGlow24[kIdx] = 1;

        // 3) Draw the photorealistic 3D Blender Steinway Keyboard Dock!
        const stageFade = 1 - finaleExpand * 0.78;
        ctx.save();
        ctx.globalAlpha = Math.max(0.16, stageFade);

        const pianoImg = piano3dDockImgRef.current;
        if (pianoImg && pianoImg.complete && pianoImg.naturalWidth > 0) {
          const srcY = Math.round(pianoImg.naturalHeight * 0.28);
          const srcH = pianoImg.naturalHeight - srcY;
          ctx.drawImage(
            pianoImg,
            0,
            srcY,
            pianoImg.naturalWidth,
            srcH,
            dockLeft,
            dockTop,
            dockW,
            dockH,
          );
        }

        // 4) Realistic 3D Champagne-Gold Key-Press Lighting Glaze preserving real ivory/ebony 3D texture!
        // White keys: warm golden multiply tint + subtle hinge press shadow near the burgundy felt
        for (let k = 0; k < whiteKeyCount; k += 1) {
          const g = Math.max(0, Math.min(1, keyGlow24[whiteSemi24[k]]));
          if (g <= 0.02) continue;
          const kx = keysLeft + k * whiteKeyW;

          ctx.save();
          ctx.globalCompositeOperation = "multiply";
          ctx.fillStyle = `rgba(232, 186, 94, ${g * 0.82})`;
          ctx.beginPath();
          ctx.roundRect(kx + 1, keysTopY, whiteKeyW - 2, whiteKeyH, [1, 1, 5, 5]);
          ctx.fill();
          ctx.restore();

          // Subtle fallboard depression shadow at the top of the pressed ivory key
          const depShadow = ctx.createLinearGradient(kx, keysTopY, kx, keysTopY + 18);
          depShadow.addColorStop(0, `rgba(12, 6, 4, ${g * 0.42})`);
          depShadow.addColorStop(1, "rgba(12, 6, 4, 0)");
          ctx.fillStyle = depShadow;
          ctx.fillRect(kx + 1, keysTopY, whiteKeyW - 2, 18);
        }

        // Re-overlay pressed black keys cleanly on top so white-key glaze never bleeds onto adjacent ebony keys!
        for (let b = 0; b < blackSlots24.length; b += 1) {
          const slot = blackSlots24[b];
          const g = Math.max(0, Math.min(1, keyGlow24[blackSemi24[b]]));
          const bkx = keysLeft + (slot + 1) * whiteKeyW - blackKeyW * 0.5;
          if (g > 0.02) {
            ctx.fillStyle = `rgba(224, 184, 106, ${g * 0.88})`;
            ctx.beginPath();
            ctx.roundRect(bkx + 1, keysTopY, blackKeyW - 2, blackKeyH, [0, 0, 4, 4]);
            ctx.fill();
          } else if (pianoImg && pianoImg.complete && pianoImg.naturalWidth > 0) {
            // Keep unpressed 3D ebony keys crisp even when adjacent white keys are lit gold!
            const relX = (bkx - dockLeft) / dockW;
            const relW = blackKeyW / dockW;
            const srcX = relX * pianoImg.naturalWidth;
            const srcW = relW * pianoImg.naturalWidth;
            const srcTop = pianoImg.naturalHeight * 0.395;
            const srcH = pianoImg.naturalHeight * (0.745 - 0.395);
            ctx.drawImage(pianoImg, srcX, srcTop, srcW, srcH, bkx, keysTopY, blackKeyW, blackKeyH);
          }
        }
        ctx.restore();

        drawRecitalFinaleTapestry(isMobile);
        st.djRipples = [];
      } else if (isRhythmLaneTheme) {
        // 턴테이블 톤앤매너(미드나잇 옵시디언-플럼 라운지 + 템포별 배경 조명 아래에 두고, 음표·건반은 항상 순수 색상 유지)
        const bgGrad = ctx.createRadialGradient(
          w * 0.5,
          h * 0.55,
          20,
          w * 0.5,
          h * 0.55,
          Math.max(w, h) * 0.78,
        );
        bgGrad.addColorStop(0, "#191124");
        bgGrad.addColorStop(0.55, "#0d0814");
        bgGrad.addColorStop(1, "#050408");
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Apply tempo-reactive stage lighting strictly to the BACKGROUND (underneath notes & piano keys!)
        if (fastMood > 0.01) {
          ctx.fillStyle = `rgba(54, 18, 16, ${0.46 * fastMood})`;
          ctx.fillRect(0, 0, w, h);
          const fg = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
          fg.addColorStop(0, `rgba(204, 82, 48, ${0.44 * fastMood})`);
          fg.addColorStop(0.5, `rgba(218, 140, 48, ${0.26 * fastMood})`);
          fg.addColorStop(1, "rgba(24, 8, 8, 0)");
          ctx.fillStyle = fg;
          ctx.fillRect(0, 0, w, h);
        }
        if (slowMood > 0.01) {
          ctx.fillStyle = `rgba(10, 16, 46, ${0.46 * slowMood})`;
          ctx.fillRect(0, 0, w, h);
          const sg = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.45, Math.max(w, h) * 0.76);
          sg.addColorStop(0, `rgba(42, 68, 152, ${0.46 * slowMood})`);
          sg.addColorStop(0.55, `rgba(22, 36, 94, ${0.28 * slowMood})`);
          sg.addColorStop(1, "rgba(6, 10, 28, 0)");
          ctx.fillStyle = sg;
          ctx.fillRect(0, 0, w, h);
        }

        st.vinylGlow *= Math.pow(0.88, dt * 0.0625);
        st.vinylArmBounce *= Math.pow(0.83, dt * 0.0625);

        const isMobile = w < 640;
        const hasTopLyrics = Boolean(
          stageOverlayRef.current.activeAmazingGraceLyric && !st.isCompleted,
        );
        const topY = hasTopLyrics ? Math.max(206, h * 0.27) : Math.max(152, h * 0.2);
        const kbH = isMobile ? 86 : 102;
        const kbBottomMargin = 50;
        const judgeY = h - kbH - kbBottomMargin;
        const laneH = Math.max(180, judgeY - topY);
        const cx = w * 0.5;
        const laneW = Math.min(w - (isMobile ? 20 : 96), isMobile ? 420 : 680);
        const laneLeft = cx - laneW * 0.5;
        const laneRight = cx + laneW * 0.5;

        // Use the ultra-responsive smooth camera (pipeCamPos) so fast Allegro runs glide seamlessly with zero stutter or teleporting!
        const laneCam = st.pipeCamPos;
        const nextTargetC =
          st.bunchPositions[
            Math.min(st.nextTargetBunchIndex, Math.max(0, st.bunchPositions.length - 1))
          ] ?? laneCam;
        const isNoteArrived = !st.isCompleted && Math.abs(nextTargetC - laneCam) < 0.015;

        ctx.save();

        // 0) Steady Turntable Midnight Lounge Halo behind the Judgment Line (zero tap flashing!)
        const aura = ctx.createRadialGradient(cx, judgeY, 16, cx, judgeY, Math.max(laneW * 0.9, 360));
        aura.addColorStop(0, "rgba(128, 64, 152, 0.14)");
        aura.addColorStop(0.55, "rgba(216, 168, 86, 0.05)");
        aura.addColorStop(1, "rgba(5, 4, 8, 0)");
        ctx.fillStyle = aura;
        ctx.fillRect(0, topY - 40, w, h - topY + 40);

        // Pre-compute exact 2-Octave (C3=48 .. B4=71 -> 24 semitones: 14 white + 10 black keys) geometry!
        // Preserves natural left-to-right pitch contour (e.g. Moonlight Sonata G#3 -> C#4 -> E4 ascends smoothly left -> right!)
        const kbTopY = judgeY + 10;
        const kbBodyH = kbH - 10;
        const whiteKeyCount = 14; // 2 full octaves: C3..B3 + C4..B4
        const keyGap = isMobile ? 2 : 2.5;
        const whiteKeyW = (laneW - keyGap * (whiteKeyCount - 1)) / whiteKeyCount;
        const blackKeyW = whiteKeyW * 0.5;
        const blackKeyH = kbBodyH * 0.54;

        // Map any MIDI note into 0..23 (C3=0 .. B4=23), keeping bass in left octave & high treble in right octave
        const midiToKeyIdx24 = (midi: number): number => {
          let m = midi;
          while (m < 48) m += 12;
          while (m > 71) m -= 12;
          return m - 48;
        };

        const whiteSemi24 = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23];
        const blackSlots24 = [0, 1, 3, 4, 5, 7, 8, 10, 11, 12];
        const blackSemi24 = [1, 3, 6, 8, 10, 13, 15, 18, 20, 22];

        const keyRect24 = new Array<{ x: number; w: number; isBlack: boolean }>(24);
        for (let k = 0; k < whiteKeyCount; k += 1) {
          keyRect24[whiteSemi24[k]] = {
            x: laneLeft + k * (whiteKeyW + keyGap),
            w: whiteKeyW,
            isBlack: false,
          };
        }
        for (let b = 0; b < blackSlots24.length; b += 1) {
          const slot = blackSlots24[b];
          keyRect24[blackSemi24[b]] = {
            x: laneLeft + (slot + 1) * whiteKeyW + slot * keyGap - blackKeyW * 0.5,
            w: blackKeyW,
            isBlack: true,
          };
        }

        // Whisper-thin vertical key-column hairlines that fade smoothly out into the upper background
        const colLineGrad = ctx.createLinearGradient(0, topY, 0, judgeY);
        colLineGrad.addColorStop(0, "rgba(176, 152, 206, 0)");
        colLineGrad.addColorStop(0.55, "rgba(176, 152, 206, 0.045)");
        colLineGrad.addColorStop(1, "rgba(176, 152, 206, 0.11)");
        ctx.strokeStyle = colLineGrad;
        ctx.lineWidth = 1;
        for (let k = 1; k < whiteKeyCount; k += 1) {
          const vx = laneLeft + k * (whiteKeyW + keyGap) - keyGap * 0.5;
          ctx.beginPath();
          ctx.moveTo(vx, topY);
          ctx.lineTo(vx, judgeY);
          ctx.stroke();
        }

        // 2) High-Contrast Flat Matte Falling Note Ribbons aligned 1:1 with the 2-Octave Keyboard!
        ctx.save();
        ctx.beginPath();
        ctx.rect(laneLeft, topY, laneW, laneH + 8);
        ctx.clip();

        if (!st.isCompleted && st.notes.length > 0) {
          const visibleSpanC = 0.28;
          const seenKeyInBunch = new Set<number>();

          for (let i = st.notes.length - 1; i >= 0; i -= 1) {
            const nv = st.notes[i];
            if (nv.isFollower) continue;
            const cPos = st.bunchPositions[nv.bunchIndex] ?? nv.curX;
            const distC = cPos - laneCam;
            if (distC < -0.04 || distC > visibleSpanC) continue;

            const kIdx = midiToKeyIdx24(nv.midi);
            const dedupeKey = nv.bunchIndex * 32 + kIdx;
            if (seenKeyInBunch.has(dedupeKey)) continue;
            seenKeyInBunch.add(dedupeKey);

            const kr = keyRect24[kIdx];
            if (!kr) continue;

            const normDist = distC / visibleSpanC;
            const noteBottomY = judgeY - normDist * laneH;
            const isNext = nv.bunchIndex === st.nextTargetBunchIndex;
            const durRatio = Math.max(0, Math.min(1, (nv.durationMs - 220) / 700));
            const noteH = (isMobile ? 24 : 32) + durRatio * (isMobile ? 24 : 34);
            const noteTopY = noteBottomY - noteH;
            if (noteTopY > judgeY) continue;
            const nw = kr.isBlack
              ? Math.max(8, kr.w * 0.88)
              : Math.max(11, kr.w * 0.66);
            const nx = kr.x + (kr.w - nw) * 0.5;
            const fadeTop = Math.min(1, Math.pow(Math.max(0, 1 - Math.max(0, normDist)), 0.6) * 2.1);
            const fadeOut = distC < 0 ? Math.max(0, 1 + distC / 0.04) : 1;
            const r = Math.min(7, nw * 0.48);

            ctx.fillStyle =
              isNext && isNoteArrived
                ? `rgba(248, 244, 255, ${fadeTop * fadeOut})`
                : `rgba(198, 186, 226, ${fadeTop * fadeOut * 0.92})`;
            ctx.beginPath();
            ctx.roundRect(nx, noteTopY, nw, noteH, r);
            ctx.fill();
          }
        }
        ctx.restore();

        // Gently dim the keyboard/rail during 100% finale so the upper-stage Finale Score Tapestry shines cleanly
        const stageFade = 1 - finaleExpand * 0.78;
        ctx.save();
        ctx.globalAlpha = Math.max(0.15, stageFade);

        // 3) Steady Hairline Judgment Rail (never flashes on tap)
        ctx.strokeStyle = "rgba(198, 186, 224, 0.56)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(laneLeft, judgeY);
        ctx.lineTo(laneRight, judgeY);
        ctx.stroke();

        // 4) 2-Octave Smooth-Blended Grand Piano Keyboard synced 1:1 with the falling notes
        const lastPlayedIdx = st.nextTargetBunchIndex - 1;
        const lastPlayedKeys = new Set<number>();
        const nextTargetKeys = new Set<number>();
        if (!st.isCompleted) {
          for (const nv of st.notes) {
            if (nv.isFollower) continue;
            if (nv.bunchIndex === lastPlayedIdx) {
              lastPlayedKeys.add(midiToKeyIdx24(nv.midi));
            } else if (nv.bunchIndex === st.nextTargetBunchIndex) {
              nextTargetKeys.add(midiToKeyIdx24(nv.midi));
            }
          }
        }

        const heldKeys = new Set<number>();
        for (const kIdx of lastPlayedKeys) {
          if (!isNoteArrived || nextTargetKeys.has(kIdx)) {
            heldKeys.add(kIdx);
          }
        }

        const keyGlow24 = new Array<number>(24).fill(0);
        const keyDecay = Math.pow(0.89, dt * 0.0625);
        for (let m = 0; m < 128; m += 1) {
          const kIdx = midiToKeyIdx24(m);
          if (heldKeys.has(kIdx)) {
            if (st.pianoKeyGlow[m] > 0.01) {
              st.pianoKeyGlow[m] = 1;
            }
          } else if (st.pianoKeyGlow[m] > 0.005) {
            st.pianoKeyGlow[m] *= keyDecay;
          } else {
            st.pianoKeyGlow[m] = 0;
          }
          if (st.pianoKeyGlow[m] > keyGlow24[kIdx]) {
            keyGlow24[kIdx] = st.pianoKeyGlow[m];
          }
        }
        for (const kIdx of heldKeys) {
          keyGlow24[kIdx] = 1;
        }

        // Classic Grand-Piano deep burgundy felt strip tucked right along the top fallboard edge
        ctx.fillStyle = "#3c141e";
        ctx.fillRect(laneLeft, kbTopY - 3, laneW, 3.5);

        // 14 Real-Feel Grand Piano White Keys (2 octaves: C3..B4)
        for (let k = 0; k < whiteKeyCount; k += 1) {
          const kx = laneLeft + k * (whiteKeyW + keyGap);
          const g = Math.max(0, Math.min(1, keyGlow24[whiteSemi24[k]]));
          const strikeDip = g > 0.5 ? st.vinylArmBounce * 0.25 : 0;
          const depth = Math.min(1, g * 0.85 + strikeDip);

          const r = Math.round(204 + (224 - 204) * g);
          const gr = Math.round(198 + (186 - 198) * g);
          const bl = Math.round(214 + (110 - 214) * g);

          const lipH = 9 - depth * 7.5;
          const frontR = Math.max(0, r - 56);
          const frontG = Math.max(0, gr - 56);
          const frontB = Math.max(0, bl - 56);

          ctx.fillStyle = "rgba(5, 3, 9, 0.55)";
          ctx.beginPath();
          ctx.roundRect(kx, kbTopY + 3, whiteKeyW, kbBodyH + 1, [2, 2, 5, 5]);
          ctx.fill();

          ctx.fillStyle = `rgb(${frontR}, ${frontG}, ${frontB})`;
          ctx.beginPath();
          ctx.roundRect(kx, kbTopY, whiteKeyW, kbBodyH, [2, 2, 5, 5]);
          ctx.fill();

          const surfaceH = kbBodyH - lipH;
          ctx.fillStyle = `rgb(${r}, ${gr}, ${bl})`;
          ctx.beginPath();
          ctx.roundRect(kx, kbTopY, whiteKeyW, surfaceH, [2, 2, 4, 4]);
          ctx.fill();
        }

        // 10 Real-Feel Grand Piano Black Keys (2 octaves: C#3..A#4)
        for (let b = 0; b < blackSlots24.length; b += 1) {
          const slot = blackSlots24[b];
          const g = Math.max(0, Math.min(1, keyGlow24[blackSemi24[b]]));
          const strikeDip = g > 0.5 ? st.vinylArmBounce * 0.25 : 0;
          const depth = Math.min(1, g * 0.85 + strikeDip);
          const bkx = laneLeft + (slot + 1) * whiteKeyW + slot * keyGap - blackKeyW * 0.5;
          const r = Math.round(36 + (224 - 36) * g);
          const gr = Math.round(28 + (186 - 28) * g);
          const bl = Math.round(50 + (110 - 50) * g);

          const shadowOff = 4.5 * (1 - depth * 0.78);
          ctx.fillStyle = `rgba(6, 4, 12, ${0.44 * (1 - depth * 0.5)})`;
          ctx.beginPath();
          ctx.roundRect(bkx + shadowOff * 0.55, kbTopY + shadowOff, blackKeyW, blackKeyH, [0, 0, 3, 3]);
          ctx.fill();

          const bLipH = 7 - depth * 5.5;
          ctx.fillStyle = `rgb(${Math.max(0, r - 42)}, ${Math.max(0, gr - 42)}, ${Math.max(0, bl - 42)})`;
          ctx.beginPath();
          ctx.roundRect(bkx, kbTopY, blackKeyW, blackKeyH, [0, 0, 3, 3]);
          ctx.fill();

          ctx.fillStyle = `rgb(${r}, ${gr}, ${bl})`;
          ctx.beginPath();
          ctx.roundRect(bkx, kbTopY, blackKeyW, blackKeyH - bLipH, [0, 0, 2.5, 2.5]);
          ctx.fill();
        }
        ctx.restore();

        // 4.5) Upper-Stage Finale Score Tapestry on 100% completion (exact Recital Bar vertical pill-bar tapestry!)
        if (st.isCompleted && finaleExpand > 0.01 && st.miniDots.length > 0) {
          const marginX = w * (isMobile ? 0.08 - finaleExpand * 0.02 : 0.14 - finaleExpand * 0.03);
          const scoreW = w - marginX * 2;
          const finaleTop = isMobile ? h * 0.12 : h * 0.14;
          const finaleH = isMobile ? h * 0.2 : h * 0.27;
          const stepCount = Math.max(1, st.bunchPositions.length);
          const avgGapPx = scoreW / stepCount;
          const mobileMiniBarW = Math.max(1.1, Math.min(1.9, avgGapPx * 0.42));
          const mobileFinaleBarW = Math.max(1.4, Math.min(2.6, avgGapPx * 0.44));
          const barW = isMobile
            ? mobileMiniBarW + finaleExpand * (mobileFinaleBarW - mobileMiniBarW)
            : 2.6 + finaleExpand * 2.4;
          const baseBarH = isMobile ? 6.0 + finaleExpand * 4.5 : 7.5 + finaleExpand * 12;

          ctx.save();
          if (!isMobile) {
            ctx.globalCompositeOperation = "screen";
          }
          for (const d of st.miniDots) {
            const dx = marginX + d.normX * scoreW;
            const dy = finaleTop + d.normY * finaleH;
            const bh = baseBarH * (d.radius > 2.3 ? 1.18 : 0.96);

            const [cr, cg, cb] = PARLIAMENT_NOTES[d.tintIndex];
            const sr = Math.min(244, cr + 34);
            const sg = Math.min(234, cg + 34);
            const sb = Math.min(220, cb + 26);

            const shimmer =
              ((isMobile ? 0.74 : 0.62) + 0.18 * Math.sin(now * 0.0016 + d.normX * 7)) *
              finaleExpand;
            const mix = 0.22 + finaleExpand * 0.36;
            const rr = Math.min(255, Math.round(sr * (1 - mix) + 244 * mix));
            const gg = Math.min(255, Math.round(sg * (1 - mix) + 224 * mix));
            const bb = Math.min(255, Math.round(sb * (1 - mix) + 174 * mix));
            ctx.globalAlpha = shimmer;
            ctx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
            ctx.beginPath();
            ctx.roundRect(dx - barW * 0.5, dy - bh * 0.5, barW, bh, barW * 0.5);
            ctx.fill();
          }
          ctx.restore();
        }

        // Keep area above keyboard 100% calm (zero tap flares or sparks!)
        st.djRipples = [];
        ctx.restore();
      } else if (isHarpTheme) {
        // 1) 🎼 오케스트라 하프 현 (위: 16열 낙하 음표 / 아래: 16줄 진동 하프 도크)
        drawLoungeBackdrop();
        const isMobile = w < 640;
        const hasTopLyrics = Boolean(
          stageOverlayRef.current.activeAmazingGraceLyric && !st.isCompleted,
        );
        const topY = hasTopLyrics ? Math.max(202, h * 0.26) : Math.max(146, h * 0.19);
        const dockH = isMobile ? 112 : 134;
        const dockBottomMargin = 48;
        const judgeY = h - dockH - dockBottomMargin;
        const cx = w * 0.5;
        const harpW = Math.min(w - (isMobile ? 28 : 110), isMobile ? 350 : 620);
        const harpLeft = cx - harpW * 0.5;
        const stringCount = 16;
        const colW = harpW / stringCount;

        // Subtle vertical guide lines above each harp string
        const colLineGrad = ctx.createLinearGradient(0, topY, 0, judgeY);
        colLineGrad.addColorStop(0, "rgba(176, 152, 206, 0)");
        colLineGrad.addColorStop(0.55, "rgba(176, 152, 206, 0.04)");
        colLineGrad.addColorStop(1, "rgba(176, 152, 206, 0.12)");
        ctx.strokeStyle = colLineGrad;
        ctx.lineWidth = 1;
        for (let s = 0; s < stringCount; s += 1) {
          const sx = harpLeft + (s + 0.5) * colW;
          ctx.beginPath();
          ctx.moveTo(sx, topY);
          ctx.lineTo(sx, judgeY);
          ctx.stroke();
        }

        const midiToHarpStr = (midi: number) =>
          Math.floor(Math.max(0, Math.min(0.999, (midi - 45) / 36)) * stringCount);

        drawInstrumentFallingNotes(harpLeft, harpW, topY, judgeY, isMobile, (midi) => {
          const sIdx = midiToHarpStr(midi);
          return { x: harpLeft + sIdx * colW, w: colW, id: sIdx, narrow: true };
        });

        // Decay per-MIDI glow folded onto 16 harp strings
        const strGlow = new Array<number>(stringCount).fill(0);
        const keyDecay = Math.pow(0.92, dt * 0.0625);
        for (let m = 0; m < 128; m += 1) {
          if (st.pianoKeyGlow[m] > 0.005) {
            const sIdx = midiToHarpStr(m);
            strGlow[sIdx] = Math.max(strGlow[sIdx], st.pianoKeyGlow[m]);
            st.pianoKeyGlow[m] *= keyDecay;
          } else {
            st.pianoKeyGlow[m] = 0;
          }
        }

        const stageFade = 1 - finaleExpand * 0.78;
        ctx.save();
        ctx.globalAlpha = Math.max(0.15, stageFade);

        const dockTop = judgeY + 8;
        const dockBot = judgeY + dockH;
        const getBottomY = (u: number) => dockBot - u * (dockH * 0.24);

        // Sleek bottom curved harp frame bar
        ctx.strokeStyle = "rgba(196, 168, 118, 0.42)";
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.beginPath();
        for (let i = 0; i <= 20; i += 1) {
          const u = i / 20;
          const x = harpLeft + u * harpW;
          const y = getBottomY(u);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // 16 Vertical Vibrating Harp Strings in the bottom dock
        for (let s = 0; s < stringCount; s += 1) {
          const u = (s + 0.5) / stringCount;
          const sx = harpLeft + u * harpW;
          const y1 = dockTop;
          const y2 = getBottomY(u);
          const g = strGlow[s];

          const isCString = s % 7 === 0;
          const baseR = isCString ? 186 : 162;
          const baseG = isCString ? 128 : 148;
          const baseB = isCString ? 138 : 188;
          const r = Math.round(baseR + (242 - baseR) * g);
          const gr = Math.round(baseG + (208 - baseG) * g);
          const bl = Math.round(baseB + (126 - baseB) * g);
          const vibAmp = g * (isMobile ? 7 : 10) * Math.sin(now * (0.05 + s * 0.004) + s);

          ctx.strokeStyle = `rgba(${r}, ${gr}, ${bl}, ${0.5 + g * 0.5})`;
          ctx.lineWidth = 1.6 + g * 2.2;
          ctx.beginPath();
          for (let k = 0; k <= 14; k += 1) {
            const t = k / 14;
            const py = y1 + (y2 - y1) * t;
            const px = sx + Math.sin(t * Math.PI) * vibAmp;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();

          ctx.fillStyle = g > 0.15 ? "#e0ba6e" : "rgba(216, 192, 138, 0.5)";
          ctx.beginPath();
          ctx.arc(sx, y1, 2.5 + g * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        drawRecitalFinaleTapestry(isMobile);
        st.djRipples = [];
      } else if (isVibraphoneTheme) {
        // 2) ✨ 비브라폰 공명판 (위: 12열 낙하 음표 / 아래: 12개 계단형 공명 바 도크)
        drawLoungeBackdrop();
        const isMobile = w < 640;
        const hasTopLyrics = Boolean(
          stageOverlayRef.current.activeAmazingGraceLyric && !st.isCompleted,
        );
        const topY = hasTopLyrics ? Math.max(202, h * 0.26) : Math.max(146, h * 0.19);
        const dockH = isMobile ? 104 : 124;
        const dockBottomMargin = 48;
        const judgeY = h - dockH - dockBottomMargin;
        const cx = w * 0.5;
        const barCount = 12;
        const rackW = Math.min(w - (isMobile ? 24 : 100), isMobile ? 360 : 660);
        const rackLeft = cx - rackW * 0.5;
        const barGap = isMobile ? 4 : 8;
        const barW = (rackW - barGap * (barCount - 1)) / barCount;

        // Subtle column hairlines above each resonator bar
        const colLineGrad = ctx.createLinearGradient(0, topY, 0, judgeY);
        colLineGrad.addColorStop(0, "rgba(176, 152, 206, 0)");
        colLineGrad.addColorStop(0.55, "rgba(176, 152, 206, 0.04)");
        colLineGrad.addColorStop(1, "rgba(176, 152, 206, 0.1)");
        ctx.strokeStyle = colLineGrad;
        ctx.lineWidth = 1;
        for (let i = 1; i < barCount; i += 1) {
          const vx = rackLeft + i * (barW + barGap) - barGap * 0.5;
          ctx.beginPath();
          ctx.moveTo(vx, topY);
          ctx.lineTo(vx, judgeY);
          ctx.stroke();
        }

        const midiToVibBar = (midi: number) =>
          Math.floor(Math.max(0, Math.min(0.999, (midi - 48) / 30)) * barCount);

        drawInstrumentFallingNotes(rackLeft, rackW, topY, judgeY, isMobile, (midi) => {
          const bIdx = midiToVibBar(midi);
          return { x: rackLeft + bIdx * (barW + barGap), w: barW, id: bIdx };
        });

        const barGlow = new Array<number>(barCount).fill(0);
        const keyDecay = Math.pow(0.9, dt * 0.0625);
        for (let m = 0; m < 128; m += 1) {
          if (st.pianoKeyGlow[m] > 0.005) {
            const bIdx = midiToVibBar(m);
            barGlow[bIdx] = Math.max(barGlow[bIdx], st.pianoKeyGlow[m]);
            st.pianoKeyGlow[m] *= keyDecay;
          } else {
            st.pianoKeyGlow[m] = 0;
          }
        }

        const stageFade = 1 - finaleExpand * 0.78;
        ctx.save();
        ctx.globalAlpha = Math.max(0.15, stageFade);

        const dockTop = judgeY + 10;
        const maxBarH = dockH - 12;
        const minBarH = maxBarH * 0.58;

        // Horizontal suspension cord behind the bars
        ctx.strokeStyle = "rgba(196, 176, 146, 0.25)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rackLeft - 6, dockTop + minBarH * 0.45);
        ctx.lineTo(rackLeft + rackW + 6, dockTop + minBarH * 0.45);
        ctx.stroke();

        // 12 Stair-Stepped Flat Matte Resonator Bars anchored at top under judgeY
        for (let i = 0; i < barCount; i += 1) {
          const u = i / (barCount - 1);
          const bx = rackLeft + i * (barW + barGap);
          const bh = maxBarH - (maxBarH - minBarH) * u;
          const g = barGlow[i];
          const lipH = 7 - g * 5.5;

          const r = Math.round(182 + (224 - 182) * g);
          const gr = Math.round(174 + (186 - 174) * g);
          const bl = Math.round(198 + (110 - 198) * g);

          ctx.fillStyle = `rgb(${Math.max(0, r - 48)}, ${Math.max(0, gr - 48)}, ${Math.max(0, bl - 48)})`;
          ctx.beginPath();
          ctx.roundRect(bx, dockTop, barW, bh, 6);
          ctx.fill();

          ctx.fillStyle = `rgb(${r}, ${gr}, ${bl})`;
          ctx.beginPath();
          ctx.roundRect(bx, dockTop, barW, bh - lipH, 5);
          ctx.fill();

          ctx.fillStyle = "rgba(22, 16, 32, 0.42)";
          ctx.beginPath();
          ctx.arc(bx + barW * 0.5, dockTop + minBarH * 0.45, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        drawRecitalFinaleTapestry(isMobile);
        st.djRipples = [];
      } else if (isGuitarTheme) {
        // 3) 🎸 어쿠스틱 기타 6현 (위: 6현 낙하 음표 / 아래: 6줄 세로 지판 + 사운드홀 도크)
        drawLoungeBackdrop();
        const isMobile = w < 640;
        const hasTopLyrics = Boolean(
          stageOverlayRef.current.activeAmazingGraceLyric && !st.isCompleted,
        );
        const topY = hasTopLyrics ? Math.max(202, h * 0.26) : Math.max(146, h * 0.19);
        const dockH = isMobile ? 108 : 128;
        const dockBottomMargin = 48;
        const judgeY = h - dockH - dockBottomMargin;
        const cx = w * 0.5;
        const boardW = Math.min(w - (isMobile ? 48 : 160), isMobile ? 280 : 420);
        const boardLeft = cx - boardW * 0.5;
        const colW = boardW / 6;

        // 6 vertical string guide lines from topY to judgeY (Left = Low E .. Right = High E)
        const colLineGrad = ctx.createLinearGradient(0, topY, 0, judgeY);
        colLineGrad.addColorStop(0, "rgba(176, 152, 206, 0)");
        colLineGrad.addColorStop(0.5, "rgba(176, 152, 206, 0.06)");
        colLineGrad.addColorStop(1, "rgba(176, 152, 206, 0.18)");
        ctx.strokeStyle = colLineGrad;
        for (let s = 0; s < 6; s += 1) {
          const sx = boardLeft + (s + 0.5) * colW;
          ctx.lineWidth = 2.2 - s * 0.22;
          ctx.beginPath();
          ctx.moveTo(sx, topY);
          ctx.lineTo(sx, judgeY);
          ctx.stroke();
        }

        const midiToGuitarStr = (midi: number) =>
          midi < 47 ? 0 : midi < 52 ? 1 : midi < 57 ? 2 : midi < 62 ? 3 : midi < 67 ? 4 : 5;

        drawInstrumentFallingNotes(boardLeft, boardW, topY, judgeY, isMobile, (midi) => {
          const sIdx = midiToGuitarStr(midi);
          return { x: boardLeft + sIdx * colW, w: colW, id: sIdx };
        });

        const stringGlow = new Array<number>(6).fill(0);
        const keyDecay = Math.pow(0.9, dt * 0.0625);
        for (let m = 0; m < 128; m += 1) {
          if (st.pianoKeyGlow[m] > 0.005) {
            const sIdx = midiToGuitarStr(m);
            stringGlow[sIdx] = Math.max(stringGlow[sIdx], st.pianoKeyGlow[m]);
            st.pianoKeyGlow[m] *= keyDecay;
          } else {
            st.pianoKeyGlow[m] = 0;
          }
        }

        const stageFade = 1 - finaleExpand * 0.78;
        ctx.save();
        ctx.globalAlpha = Math.max(0.15, stageFade);

        const dockTop = judgeY + 8;
        const dockCy = dockTop + (dockH - 8) * 0.5;

        // Subtle wooden fretboard & soundhole emblem behind the 6 strings
        ctx.fillStyle = "rgba(28, 19, 32, 0.82)";
        ctx.beginPath();
        ctx.roundRect(boardLeft - 8, dockTop, boardW + 16, dockH - 8, [3, 3, 10, 10]);
        ctx.fill();

        const holeR = Math.min((dockH - 18) * 0.48, boardW * 0.22);
        ctx.fillStyle = "rgba(8, 5, 14, 0.85)";
        ctx.beginPath();
        ctx.arc(cx, dockCy, holeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(216, 184, 126, 0.36)";
        ctx.lineWidth = 2;
        ctx.stroke();

        // 6 Plucked Vertical Guitar Strings in the bottom dock
        const stringNames = ["E", "A", "D", "G", "B", "E"];
        for (let s = 0; s < 6; s += 1) {
          const sx = boardLeft + (s + 0.5) * colW;
          const g = stringGlow[s];
          const baseThickness = 2.6 - s * 0.28;
          const vibAmp = g * 7 * Math.sin(now * (0.042 + s * 0.005) + s);
          const r = Math.round(176 + (236 - 176) * g);
          const gr = Math.round(164 + (196 - 164) * g);
          const bl = Math.round(196 + (116 - 196) * g);

          ctx.strokeStyle = `rgba(${r}, ${gr}, ${bl}, ${0.52 + g * 0.48})`;
          ctx.lineWidth = baseThickness + g * 1.4;
          ctx.beginPath();
          for (let k = 0; k <= 12; k += 1) {
            const t = k / 12;
            const py = dockTop + t * (dockH - 10);
            const px = sx + Math.sin(t * Math.PI) * vibAmp;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();

          // Pluck dot on string when struck
          if (g > 0.08) {
            ctx.fillStyle = `rgba(228, 190, 112, ${g * 0.95})`;
            ctx.beginPath();
            ctx.arc(sx, dockCy, 5 + g * 2.5, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.fillStyle = g > 0.2 ? "#e0ba6e" : "rgba(196, 184, 214, 0.45)";
          ctx.font = `600 10px "Inter", sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(stringNames[s], sx, dockTop + dockH - 18);
        }
        ctx.restore();

        drawRecitalFinaleTapestry(isMobile);
        st.djRipples = [];
      } else if (isBrassTheme) {
        // 4) 🎷 색소폰 브레스 (위: 중앙 단일 낙하 음표 / 아래: 황동 벨 도크 — 시선 완전 고정!)
        drawLoungeBackdrop();
        st.vinylGlow *= Math.pow(0.92, dt * 0.0625);

        const isMobile = w < 640;
        const hasTopLyrics = Boolean(
          stageOverlayRef.current.activeAmazingGraceLyric && !st.isCompleted,
        );
        const topY = hasTopLyrics ? Math.max(202, h * 0.26) : Math.max(146, h * 0.19);
        const dockH = isMobile ? 112 : 132;
        const dockBottomMargin = 48;
        const judgeY = h - dockH - dockBottomMargin;
        const cx = w * 0.5;
        const laneW = Math.min(w - 80, isMobile ? 160 : 210);
        const laneLeft = cx - laneW * 0.5;

        // Single center vertical guide line leading straight into the brass bell
        const colLineGrad = ctx.createLinearGradient(0, topY, 0, judgeY);
        colLineGrad.addColorStop(0, "rgba(176, 152, 206, 0)");
        colLineGrad.addColorStop(1, "rgba(176, 152, 206, 0.16)");
        ctx.strokeStyle = colLineGrad;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, topY);
        ctx.lineTo(cx, judgeY);
        ctx.stroke();

        drawInstrumentFallingNotes(laneLeft, laneW, topY, judgeY, isMobile, () => ({
          x: laneLeft,
          w: laneW,
          id: 0,
        }));

        const stageFade = 1 - finaleExpand * 0.78;
        ctx.save();
        ctx.globalAlpha = Math.max(0.15, stageFade);

        const bellR = Math.min((dockH - 16) * 0.46, isMobile ? 44 : 54);
        const bellCy = judgeY + 12 + bellR;
        const swell = st.vinylGlow;
        const curBellR = bellR * (1 + swell * 0.07);

        // Expanding breath ring from the bell
        for (let i = st.djRipples.length - 1; i >= 0; i -= 1) {
          const rp = st.djRipples[i];
          rp.r += dt * 0.12;
          rp.alpha *= Math.pow(0.94, dt * 0.0625);
          if (rp.alpha < 0.02 || rp.r > bellR * 1.6) {
            st.djRipples.splice(i, 1);
            continue;
          }
          ctx.strokeStyle = `rgba(228, 190, 112, ${rp.alpha * 0.52})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, bellCy, bellR + rp.r, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Burnished Brass Bell Dock
        ctx.fillStyle = "#1a1324";
        ctx.beginPath();
        ctx.arc(cx, bellCy, curBellR + 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(224, 186, 110, ${0.42 + swell * 0.45})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        const r = Math.round(52 + (224 - 52) * swell);
        const gr = Math.round(42 + (186 - 42) * swell);
        const bl = Math.round(64 + (110 - 64) * swell);
        ctx.fillStyle = `rgb(${r}, ${gr}, ${bl})`;
        ctx.beginPath();
        ctx.arc(cx, bellCy, curBellR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "rgba(244, 218, 156, 0.35)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(cx, bellCy, curBellR * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        drawRecitalFinaleTapestry(isMobile);
      } else if (isDrumsTheme) {
        // 5) 🥁 리얼 드럼 키트 (위: 3열 낙하 음표 / 아래: 진짜 드럼스틱 타격 + 킥 펀치 + 심벌 흔들림!)
        drawLoungeBackdrop();
        st.vinylArmBounce *= Math.pow(0.82, dt * 0.0625);
        const isMobile = w < 640;
        const hasTopLyrics = Boolean(
          stageOverlayRef.current.activeAmazingGraceLyric && !st.isCompleted,
        );
        const topY = hasTopLyrics ? Math.max(202, h * 0.26) : Math.max(146, h * 0.19);
        const dockH = isMobile ? 124 : 148;
        const dockBottomMargin = 48;
        const judgeY = h - dockH - dockBottomMargin;
        const cx = w * 0.5;
        const laneW = Math.min(w - (isMobile ? 28 : 120), isMobile ? 336 : 520);
        const laneLeft = cx - laneW * 0.5;
        const colW = laneW / 3;

        const colLineGrad = ctx.createLinearGradient(0, topY, 0, judgeY);
        colLineGrad.addColorStop(0, "rgba(176, 152, 206, 0)");
        colLineGrad.addColorStop(1, "rgba(176, 152, 206, 0.14)");
        ctx.strokeStyle = colLineGrad;
        ctx.lineWidth = 1;
        for (let c = 1; c < 3; c += 1) {
          const vx = laneLeft + c * colW;
          ctx.beginPath();
          ctx.moveTo(vx, topY);
          ctx.lineTo(vx, judgeY);
          ctx.stroke();
        }

        const midiToDrumCol = (midi: number) => (midi < 54 ? 1 : midi <= 66 ? 0 : 2);

        drawInstrumentFallingNotes(laneLeft, laneW, topY, judgeY, isMobile, (midi) => {
          const cIdx = midiToDrumCol(midi);
          return { x: laneLeft + cIdx * colW, w: colW, id: cIdx };
        });

        const padGlow3 = [0, 0, 0];
        const keyDecay = Math.pow(0.88, dt * 0.0625);
        for (let m = 0; m < 128; m += 1) {
          if (st.pianoKeyGlow[m] > 0.005) {
            const cIdx = midiToDrumCol(m);
            padGlow3[cIdx] = Math.max(padGlow3[cIdx], st.pianoKeyGlow[m]);
            st.pianoKeyGlow[m] *= keyDecay;
          } else {
            st.pianoKeyGlow[m] = 0;
          }
        }

        const stageFade = 1 - finaleExpand * 0.78;
        ctx.save();
        ctx.globalAlpha = Math.max(0.15, stageFade);

        const padCy = judgeY + 14 + (dockH - 20) * 0.5;
        const baseR = Math.min(colW * 0.39, (dockH - 26) * 0.46, isMobile ? 44 : 54);
        const padDefs = [
          { idx: 0, label: "SNARE", rMul: 0.94, kind: "snare" as const },
          { idx: 1, label: "KICK", rMul: 1.06, kind: "kick" as const },
          { idx: 2, label: "CYMBAL", rMul: 0.98, kind: "cymbal" as const },
        ];

        for (const pd of padDefs) {
          const px = laneLeft + (pd.idx + 0.5) * colW;
          const g = Math.max(0, Math.min(1, padGlow3[pd.idx]));
          const hitImpact = g * (0.7 + st.vinylArmBounce * 0.3);

          // Real drum physics:
          // - SNARE: crisp downward recoil + taut skin vibration ripple
          // - KICK: deep bass punch outward thump + sub-wave
          // - CYMBAL: realistic brass tilt & shimmer wobble on stand!
          const recoilY = pd.kind === "snare" ? hitImpact * 5.5 : pd.kind === "kick" ? hitImpact * 2.5 : 0;
          const pr =
            pd.kind === "kick"
              ? baseR * pd.rMul * (1 + hitImpact * 0.075)
              : baseR * pd.rMul * (1 - hitImpact * 0.045);
          const py = padCy + recoilY;

          ctx.save();
          ctx.translate(px, py);
          if (pd.kind === "cymbal" && g > 0.03) {
            // Authentic cymbal wobble on its stand when struck!
            const wobble = Math.sin(now * 0.055) * g * 0.12;
            ctx.scale(1, 1 - Math.abs(wobble) * 0.85);
            ctx.rotate(wobble * 0.9);
          }

          // Acoustic shockwave ripple around struck drum
          if (g > 0.06) {
            const waveR = pr + (1 - g) * (pr * 0.48);
            ctx.strokeStyle = `rgba(228, 190, 112, ${g * 0.46})`;
            ctx.lineWidth = pd.kind === "kick" ? 3 : 1.8;
            ctx.beginPath();
            ctx.arc(0, 0, waveR, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Drum shell shadow & chrome/wood hoop
          ctx.fillStyle = "#120c1b";
          ctx.beginPath();
          ctx.arc(0, 4, pr + 6, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = pd.kind === "cymbal" ? "#463520" : "#2b2436";
          ctx.beginPath();
          ctx.arc(0, 0, pr + 5.5, 0, Math.PI * 2);
          ctx.fill();

          // 8 metal tension lugs around SNARE & KICK rims for real drum silhouette
          if (pd.kind !== "cymbal") {
            ctx.fillStyle = "rgba(216, 206, 228, 0.48)";
            for (let l = 0; l < 8; l += 1) {
              const ang = (l / 8) * Math.PI * 2;
              ctx.beginPath();
              ctx.arc(Math.cos(ang) * (pr + 3), Math.sin(ang) * (pr + 3), 2.1, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // Drumhead / Cymbal surface (smooth flat matte lerp -> warm amber gold on strike)
          const baseRCol = pd.kind === "cymbal" ? 132 : pd.kind === "snare" ? 186 : 64;
          const baseGCol = pd.kind === "cymbal" ? 108 : pd.kind === "snare" ? 180 : 54;
          const baseBCol = pd.kind === "cymbal" ? 68 : pd.kind === "snare" ? 196 : 84;
          const r = Math.round(baseRCol + (232 - baseRCol) * g);
          const gr = Math.round(baseGCol + (192 - baseGCol) * g);
          const bl = Math.round(baseBCol + (112 - baseBCol) * g);

          ctx.fillStyle = `rgb(${r}, ${gr}, ${bl})`;
          ctx.beginPath();
          ctx.arc(0, 0, pr, 0, Math.PI * 2);
          ctx.fill();

          // Drumhead skin vibration ripple / Cymbal lathed grooves
          if (pd.kind === "cymbal") {
            ctx.strokeStyle = `rgba(250, 232, 180, ${0.22 + g * 0.32})`;
            ctx.lineWidth = 1.1;
            for (const ratio of [0.36, 0.56, 0.76]) {
              ctx.beginPath();
              ctx.arc(0, 0, pr * ratio, 0, Math.PI * 2);
              ctx.stroke();
            }
            // Cymbal center bell & stand wingnut
            ctx.fillStyle = "#5a4424";
            ctx.beginPath();
            ctx.arc(0, 0, pr * 0.18, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#d8c08a";
            ctx.beginPath();
            ctx.arc(0, 0, pr * 0.06, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Subtle inner drumhead vibration ring
            ctx.strokeStyle =
              pd.kind === "snare"
                ? `rgba(28, 20, 38, ${0.16 + g * 0.18})`
                : `rgba(232, 224, 242, ${0.14 + g * 0.28})`;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(0, 0, pr * (0.68 - hitImpact * 0.08), 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.fillStyle =
            pd.kind === "snare" || g > 0.4 ? "#1d1306" : "rgba(224, 216, 236, 0.68)";
          ctx.font = `600 ${Math.max(9, Math.round(pr * 0.2))}px "Inter", "Pretendard", sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(pd.label, 0, pd.kind === "cymbal" ? pr * 0.44 : 1);
          ctx.restore();
        }

        // Always render EXACTLY 2 real wooden drumsticks (Left Stick + Right Stick) poised & swinging onto the struck pads!
        const snareX = laneLeft + 0.5 * colW;
        const kickX = laneLeft + 1.5 * colW;
        const cymbalX = laneLeft + 2.5 * colW;
        const isEvenHit = st.nextTargetBunchIndex % 2 === 0;

        // Left stick targets SNARE (or alternates on KICK when SNARE is quiet)
        const leftHitKick = padGlow3[0] <= 0.08 && padGlow3[1] > 0.08 && !isEvenHit;
        const leftG = leftHitKick ? padGlow3[1] : padGlow3[0];
        const leftTargetX = leftHitKick ? kickX - baseR * 0.25 : snareX + baseR * 0.08;
        const leftRestLift = 26 * (1 - Math.min(1, leftG * 1.45));
        const leftTipX = leftTargetX;
        const leftTipY = padCy - leftRestLift;
        const leftHandleX = laneLeft - (isMobile ? 16 : 36);
        const leftHandleY = padCy + baseR * 1.12 - leftRestLift * 0.2;

        // Right stick targets CYMBAL (or alternates on KICK when CYMBAL is quiet)
        const rightHitKick = padGlow3[2] <= 0.08 && padGlow3[1] > 0.08 && (isEvenHit || !leftHitKick);
        const rightG = rightHitKick ? padGlow3[1] : padGlow3[2];
        const rightTargetX = rightHitKick ? kickX + baseR * 0.25 : cymbalX - baseR * 0.08;
        const rightRestLift = 26 * (1 - Math.min(1, rightG * 1.45));
        const rightTipX = rightTargetX;
        const rightTipY = padCy - rightRestLift;
        const rightHandleX = laneLeft + laneW + (isMobile ? 16 : 36);
        const rightHandleY = padCy + baseR * 1.12 - rightRestLift * 0.2;

        const drawDrumstick = (
          hx: number,
          hy: number,
          tx: number,
          ty: number,
          activeG: number,
        ) => {
          ctx.save();
          ctx.globalAlpha = (0.72 + Math.min(0.28, activeG * 0.4)) * stageFade;
          // Subtle shadow beneath stick
          ctx.strokeStyle = "rgba(8, 5, 14, 0.42)";
          ctx.lineWidth = isMobile ? 5 : 6.2;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(hx, hy + 5);
          ctx.lineTo(tx, ty + 5);
          ctx.stroke();

          // Warm hickory wood shaft
          ctx.strokeStyle = activeG > 0.15 ? "#e6c792" : "#bfa070";
          ctx.lineWidth = isMobile ? 4.2 : 5.2;
          ctx.beginPath();
          ctx.moveTo(hx, hy);
          ctx.lineTo(tx, ty);
          ctx.stroke();

          // Oval wooden bead tip
          ctx.fillStyle = activeG > 0.15 ? "#f8ead0" : "#dcc49a";
          ctx.beginPath();
          ctx.arc(tx, ty, isMobile ? 3.8 : 4.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        };

        drawDrumstick(leftHandleX, leftHandleY, leftTipX, leftTipY, leftG);
        drawDrumstick(rightHandleX, rightHandleY, rightTipX, rightTipY, rightG);
        ctx.restore();

        drawRecitalFinaleTapestry(isMobile);
        st.djRipples = [];
      } else if (isDrums3dTheme) {
        // 💎 Blender Cycles 2.5D 재즈 드럼 키트 (실사 3D 스네어·콘서트 킥·해머드 황동 심벌 독립 물리 애니메이션 + 2개 드럼스틱!)
        ctx.fillStyle = "#050408";
        ctx.fillRect(0, 0, w, h);

        if (fastMood > 0.01) {
          const fg = ctx.createRadialGradient(w * 0.5, h * 0.35, 30, w * 0.5, h * 0.4, Math.max(w, h) * 0.7);
          fg.addColorStop(0, `rgba(184, 78, 42, ${0.26 * fastMood})`);
          fg.addColorStop(1, "rgba(5, 4, 8, 0)");
          ctx.fillStyle = fg;
          ctx.fillRect(0, 0, w, h);
        }
        if (slowMood > 0.01) {
          const sg = ctx.createRadialGradient(w * 0.5, h * 0.35, 30, w * 0.5, h * 0.4, Math.max(w, h) * 0.7);
          sg.addColorStop(0, `rgba(36, 58, 128, ${0.28 * slowMood})`);
          sg.addColorStop(1, "rgba(5, 4, 8, 0)");
          ctx.fillStyle = sg;
          ctx.fillRect(0, 0, w, h);
        }

        st.vinylArmBounce *= Math.pow(0.82, dt * 0.0625);
        const isMobile = w < 640;
        const hasTopLyrics = Boolean(
          stageOverlayRef.current.activeAmazingGraceLyric && !st.isCompleted,
        );
        const topY = hasTopLyrics ? Math.max(198, h * 0.25) : Math.max(142, h * 0.18);
        const dockH = isMobile ? 148 : 196;
        const dockBottomMargin = 42;
        const judgeY = h - dockH - dockBottomMargin;
        const cx = w * 0.5;
        const laneW = Math.min(w - (isMobile ? 20 : 100), isMobile ? 380 : 620);
        const laneLeft = cx - laneW * 0.5;
        const colW = laneW / 3;

        // Subtle column guide hairlines above the 3 photorealistic 3D drums
        const colLineGrad = ctx.createLinearGradient(0, topY, 0, judgeY);
        colLineGrad.addColorStop(0, "rgba(216, 192, 138, 0)");
        colLineGrad.addColorStop(1, "rgba(216, 192, 138, 0.12)");
        ctx.strokeStyle = colLineGrad;
        ctx.lineWidth = 1;
        for (let c = 1; c < 3; c += 1) {
          const vx = laneLeft + c * colW;
          ctx.beginPath();
          ctx.moveTo(vx, topY);
          ctx.lineTo(vx, judgeY);
          ctx.stroke();
        }

        const midiToDrumCol = (midi: number) => (midi < 54 ? 1 : midi <= 66 ? 0 : 2);

        drawInstrumentFallingNotes(laneLeft, laneW, topY, judgeY, isMobile, (midi) => {
          const cIdx = midiToDrumCol(midi);
          return { x: laneLeft + cIdx * colW, w: colW, id: cIdx };
        });

        const padGlow3 = [0, 0, 0];
        const keyDecay = Math.pow(0.88, dt * 0.0625);
        for (let m = 0; m < 128; m += 1) {
          if (st.pianoKeyGlow[m] > 0.005) {
            const cIdx = midiToDrumCol(m);
            padGlow3[cIdx] = Math.max(padGlow3[cIdx], st.pianoKeyGlow[m]);
            st.pianoKeyGlow[m] *= keyDecay;
          } else {
            st.pianoKeyGlow[m] = 0;
          }
        }

        const stageFade = 1 - finaleExpand * 0.78;
        ctx.save();
        ctx.globalAlpha = Math.max(0.16, stageFade);

        const drumsImg = drums3dDockImgRef.current;
        const padCy = judgeY + 12 + (dockH - 12) * 0.5;
        const spriteSize = Math.min(colW * 0.96, dockH * 0.96);

        // Each 3D drum cropped cleanly from drums-3d-dock.jpg (16:9) around its exact center:
        // Snare (21.4%, 66.2%), Kick (50.0%, 66.2%), Cymbal (78.7%, 66.2%)
        const drumSpecs = [
          { idx: 0, cxFrac: 0.214, cyFrac: 0.662, cropWFrac: 0.265, kind: "snare" as const },
          { idx: 1, cxFrac: 0.5, cyFrac: 0.662, cropWFrac: 0.28, kind: "kick" as const },
          { idx: 2, cxFrac: 0.787, cyFrac: 0.662, cropWFrac: 0.265, kind: "cymbal" as const },
        ];

        for (const ds of drumSpecs) {
          const px = laneLeft + (ds.idx + 0.5) * colW;
          const g = Math.max(0, Math.min(1, padGlow3[ds.idx]));
          const hitImpact = g * (0.72 + st.vinylArmBounce * 0.28);
          const recoilY = ds.kind === "snare" ? hitImpact * 5 : ds.kind === "kick" ? hitImpact * 2 : 0;
          const scaleMul =
            ds.kind === "kick"
              ? 1 + hitImpact * 0.065
              : ds.kind === "snare"
                ? 1 - hitImpact * 0.045
                : 1;

          ctx.save();
          ctx.translate(px, padCy + recoilY);

          // Acoustic shockwave ring around struck 3D drum
          if (g > 0.06) {
            const rBase = spriteSize * 0.44;
            const waveR = rBase + (1 - g) * (rBase * 0.45);
            ctx.strokeStyle = `rgba(236, 198, 122, ${g * 0.48})`;
            ctx.lineWidth = ds.kind === "kick" ? 3 : 1.8;
            ctx.beginPath();
            ctx.arc(0, 0, waveR, 0, Math.PI * 2);
            ctx.stroke();
          }

          if (ds.kind === "cymbal" && g > 0.03) {
            // Real 3D hammered brass cymbal wobble on its stand!
            const wobble = Math.sin(now * 0.055) * g * 0.11;
            ctx.scale(1, 1 - Math.abs(wobble) * 0.85);
            ctx.rotate(wobble * 0.85);
          } else {
            ctx.scale(scaleMul, scaleMul);
          }

          if (drumsImg && drumsImg.complete && drumsImg.naturalWidth > 0) {
            const natW = drumsImg.naturalWidth;
            const natH = drumsImg.naturalHeight;
            // Square crop in source pixels matching each circular drum cleanly
            const srcSide = natW * ds.cropWFrac;
            const srcX = Math.max(0, natW * ds.cxFrac - srcSide * 0.5);
            const srcY = Math.max(0, natH * ds.cyFrac - srcSide * 0.5);
            const drawSide = spriteSize * (ds.kind === "kick" ? 1.06 : 0.98);
            ctx.drawImage(
              drumsImg,
              srcX,
              srcY,
              srcSide,
              srcSide,
              -drawSide * 0.5,
              -drawSide * 0.5,
              drawSide,
              drawSide,
            );

            // Warm golden impact light glaze directly on the struck 3D drumhead
            if (g > 0.04) {
              const rGlow = drawSide * 0.43;
              const hitGlow = ctx.createRadialGradient(0, 0, 2, 0, 0, rGlow);
              hitGlow.addColorStop(0, `rgba(255, 224, 146, ${g * 0.42})`);
              hitGlow.addColorStop(0.7, `rgba(224, 178, 92, ${g * 0.22})`);
              hitGlow.addColorStop(1, "rgba(224, 178, 92, 0)");
              ctx.save();
              ctx.globalCompositeOperation = "screen";
              ctx.fillStyle = hitGlow;
              ctx.beginPath();
              ctx.arc(0, 0, rGlow, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }
          ctx.restore();
        }

        // Always render EXACTLY 2 poised & animated wooden drumsticks striking the 3D drums!
        const snareX = laneLeft + 0.5 * colW;
        const kickX = laneLeft + 1.5 * colW;
        const cymbalX = laneLeft + 2.5 * colW;
        const isEvenHit = st.nextTargetBunchIndex % 2 === 0;
        const stickUnit = spriteSize * 0.42;

        const leftHitKick = padGlow3[0] <= 0.08 && padGlow3[1] > 0.08 && !isEvenHit;
        const leftG = leftHitKick ? padGlow3[1] : padGlow3[0];
        const leftTargetX = leftHitKick ? kickX - stickUnit * 0.22 : snareX + stickUnit * 0.08;
        const leftRestLift = 28 * (1 - Math.min(1, leftG * 1.45));
        const leftHandleX = laneLeft - (isMobile ? 14 : 38);
        const leftHandleY = padCy + stickUnit * 1.1 - leftRestLift * 0.2;

        const rightHitKick = padGlow3[2] <= 0.08 && padGlow3[1] > 0.08 && (isEvenHit || !leftHitKick);
        const rightG = rightHitKick ? padGlow3[1] : padGlow3[2];
        const rightTargetX = rightHitKick ? kickX + stickUnit * 0.22 : cymbalX - stickUnit * 0.08;
        const rightRestLift = 28 * (1 - Math.min(1, rightG * 1.45));
        const rightHandleX = laneLeft + laneW + (isMobile ? 14 : 38);
        const rightHandleY = padCy + stickUnit * 1.1 - rightRestLift * 0.2;

        const drawStick3d = (hx: number, hy: number, tx: number, ty: number, activeG: number) => {
          ctx.save();
          ctx.globalAlpha = (0.76 + Math.min(0.24, activeG * 0.35)) * stageFade;
          ctx.strokeStyle = "rgba(0, 0, 0, 0.52)";
          ctx.lineWidth = isMobile ? 5.2 : 6.4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(hx, hy + 6);
          ctx.lineTo(tx, ty + 6);
          ctx.stroke();

          const sGrad = ctx.createLinearGradient(hx, hy, tx, ty);
          sGrad.addColorStop(0, "#9e7a4c");
          sGrad.addColorStop(0.65, activeG > 0.15 ? "#ebd09c" : "#cfa974");
          sGrad.addColorStop(1, "#f6e6c4");
          ctx.strokeStyle = sGrad;
          ctx.lineWidth = isMobile ? 4.2 : 5.2;
          ctx.beginPath();
          ctx.moveTo(hx, hy);
          ctx.lineTo(tx, ty);
          ctx.stroke();

          ctx.fillStyle = "#faf0d8";
          ctx.beginPath();
          ctx.arc(tx, ty, isMobile ? 3.8 : 4.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        };

        drawStick3d(leftHandleX, leftHandleY, leftTargetX, padCy - leftRestLift, leftG);
        drawStick3d(rightHandleX, rightHandleY, rightTargetX, padCy - rightRestLift, rightG);
        ctx.restore();

        drawRecitalFinaleTapestry(isMobile);
        st.djRipples = [];
      } else if (isStringsBowTheme) {
        // 6) 🎻 바이올린 · 첼로 활 (위: 4현 낙하 음표 / 아래: 4현 지판 + 좌우로 미끄러지는 실제 활 모션!)
        drawLoungeBackdrop();
        const isMobile = w < 640;
        const hasTopLyrics = Boolean(
          stageOverlayRef.current.activeAmazingGraceLyric && !st.isCompleted,
        );
        const topY = hasTopLyrics ? Math.max(198, h * 0.25) : Math.max(142, h * 0.18);
        const dockH = isMobile ? 154 : 182;
        const dockBottomMargin = 44;
        const judgeY = h - dockH - dockBottomMargin;
        const cx = w * 0.5;
        const boardW = Math.min(w - (isMobile ? 100 : 280), isMobile ? 156 : 204);
        const boardLeft = cx - boardW * 0.5;
        const colW = boardW / 4;

        // 4 vertical string columns (G · D · A · E for violin / C · G · D · A for cello)
        const colLineGrad = ctx.createLinearGradient(0, topY, 0, judgeY);
        colLineGrad.addColorStop(0, "rgba(176, 152, 206, 0)");
        colLineGrad.addColorStop(0.5, "rgba(176, 152, 206, 0.06)");
        colLineGrad.addColorStop(1, "rgba(176, 152, 206, 0.18)");
        ctx.strokeStyle = colLineGrad;
        for (let s = 0; s < 4; s += 1) {
          const sx = boardLeft + (s + 0.5) * colW;
          ctx.lineWidth = 2.2 - s * 0.3;
          ctx.beginPath();
          ctx.moveTo(sx, topY);
          ctx.lineTo(sx, judgeY);
          ctx.stroke();
        }

        const midiToBowedStr = (midi: number) =>
          midi < 55 ? 0 : midi < 62 ? 1 : midi < 69 ? 2 : 3;

        drawInstrumentFallingNotes(boardLeft, boardW, topY, judgeY, isMobile, (midi) => {
          const sIdx = midiToBowedStr(midi);
          return { x: boardLeft + sIdx * colW, w: colW, id: sIdx };
        });

        const strGlow = [0, 0, 0, 0];
        const keyDecay = Math.pow(0.92, dt * 0.0625);
        for (let m = 0; m < 128; m += 1) {
          if (st.pianoKeyGlow[m] > 0.005) {
            const sIdx = midiToBowedStr(m);
            strGlow[sIdx] = Math.max(strGlow[sIdx], st.pianoKeyGlow[m]);
            st.pianoKeyGlow[m] *= keyDecay;
          } else {
            st.pianoKeyGlow[m] = 0;
          }
        }
        const maxStrGlow = Math.max(...strGlow);

        const stageFade = 1 - finaleExpand * 0.78;
        ctx.save();
        ctx.globalAlpha = Math.max(0.15, stageFade);

        const dockTop = judgeY + 6;
        const bodyH = dockH - 8;
        const bodyTop = dockTop + bodyH * 0.08;
        const bodyBot = dockTop + bodyH;
        const bodySpan = bodyBot - bodyTop;
        const upperW = boardW * 0.86;
        const waistW = boardW * 0.62;
        const lowerW = boardW * 1.12;
        const waistY = bodyTop + bodySpan * 0.44;
        const bridgeY = bodyTop + bodySpan * 0.56;
        const bowY = bodyTop + bodySpan * 0.43;

        // 1) Iconic Hourglass Violin / Cello Body Silhouette (upper bout -> C-bout waist -> lower bout!)
        ctx.fillStyle = "#4b2318";
        ctx.strokeStyle = "#884a2e";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, bodyTop);
        // Right side: upper bout -> C-bout waist -> lower bout -> bottom center
        ctx.bezierCurveTo(cx + upperW * 0.85, bodyTop, cx + upperW, bodyTop + bodySpan * 0.28, cx + waistW, waistY);
        ctx.bezierCurveTo(cx + lowerW * 1.08, bodyTop + bodySpan * 0.62, cx + lowerW, bodyBot, cx, bodyBot);
        // Left side mirror: bottom center -> lower bout -> C-bout waist -> upper bout -> top center
        ctx.bezierCurveTo(cx - lowerW, bodyBot, cx - lowerW * 1.08, bodyTop + bodySpan * 0.62, cx - waistW, waistY);
        ctx.bezierCurveTo(cx - upperW, bodyTop + bodySpan * 0.28, cx - upperW * 0.85, bodyTop, cx, bodyTop);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Subtle inner purfling resonance line following the hourglass curve
        ctx.strokeStyle = "rgba(216, 176, 118, 0.22)";
        ctx.lineWidth = 1;
        ctx.save();
        ctx.translate(cx, bodyTop + bodySpan * 0.5);
        ctx.scale(0.92, 0.92);
        ctx.translate(-cx, -(bodyTop + bodySpan * 0.5));
        ctx.stroke();
        ctx.restore();

        // 2) Classic Paired f-holes flanking the bridge on left & right
        ctx.strokeStyle = "#170b0a";
        ctx.lineWidth = 2.6;
        ctx.lineCap = "round";
        for (const side of [-1, 1]) {
          const fx = cx + side * (waistW * 0.64);
          const fTop = bodyTop + bodySpan * 0.34;
          const fBot = bodyTop + bodySpan * 0.68;
          ctx.beginPath();
          ctx.moveTo(fx - side * 4, fTop);
          ctx.bezierCurveTo(fx + side * 6, fTop + 10, fx - side * 8, fBot - 10, fx + side * 4, fBot);
          ctx.stroke();
          // Tiny f-hole upper & lower circular eyes
          ctx.fillStyle = "#170b0a";
          ctx.beginPath();
          ctx.arc(fx - side * 4, fTop + 1, 2.6, 0, Math.PI * 2);
          ctx.arc(fx + side * 4, fBot - 1, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }

        // 3) Sculpted Ebony Fingerboard extending cleanly down from judgeY into the upper body
        const fbBotY = bodyTop + bodySpan * 0.34;
        ctx.fillStyle = "#151019";
        ctx.beginPath();
        ctx.moveTo(boardLeft + 6, dockTop);
        ctx.lineTo(boardLeft + boardW - 6, dockTop);
        ctx.lineTo(boardLeft + boardW - 1, fbBotY);
        ctx.lineTo(boardLeft + 1, fbBotY);
        ctx.closePath();
        ctx.fill();

        // 4) Carved Maple Bridge across the center waist
        ctx.fillStyle = "#cfa86c";
        ctx.beginPath();
        ctx.roundRect(cx - boardW * 0.36, bridgeY - 2.5, boardW * 0.72, 5, 2);
        ctx.fill();

        // 5) Ebony Tailpiece tapering cleanly to the bottom endbutton + 4 tiny gold fine-tuners
        const tpTopY = bodyTop + bodySpan * 0.72;
        const tpBotY = bodyBot - 6;
        ctx.fillStyle = "#151019";
        ctx.beginPath();
        ctx.moveTo(cx - boardW * 0.28, tpTopY);
        ctx.lineTo(cx + boardW * 0.28, tpTopY);
        ctx.lineTo(cx + boardW * 0.14, tpBotY);
        ctx.lineTo(cx - boardW * 0.14, tpBotY);
        ctx.closePath();
        ctx.fill();

        // 6) 4 Taut Bowed Strings stretching from judgeY over the bridge to the tailpiece
        const strNames = soundMode === "cello" ? ["C", "G", "D", "A"] : ["G", "D", "A", "E"];
        for (let s = 0; s < 4; s += 1) {
          const topX = boardLeft + (s + 0.5) * colW;
          const tailX = cx + ((s - 1.5) / 3) * (boardW * 0.42);
          const g = strGlow[s];
          const baseThickness = 2.4 - s * 0.3;
          const vibAmp = g * 5.2 * Math.sin(now * (0.048 + s * 0.006) + s);
          const r = Math.round(190 + (246 - 190) * g);
          const gr = Math.round(178 + (214 - 178) * g);
          const bl = Math.round(204 + (132 - 204) * g);

          ctx.strokeStyle = `rgba(${r}, ${gr}, ${bl}, ${0.55 + g * 0.45})`;
          ctx.lineWidth = baseThickness + g * 1.2;
          ctx.beginPath();
          for (let k = 0; k <= 12; k += 1) {
            const t = k / 12;
            const py = dockTop + t * (tpTopY - dockTop);
            const px = topX + (tailX - topX) * t + Math.sin(t * Math.PI) * vibAmp;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();

          // Tiny gold fine-tuner dot on tailpiece
          ctx.fillStyle = g > 0.15 ? "#f4d484" : "rgba(216, 184, 126, 0.55)";
          ctx.beginPath();
          ctx.arc(tailX, tpTopY + 5, 2.2, 0, Math.PI * 2);
          ctx.fill();

          // Subtle string pitch letter above fingerboard edge
          ctx.fillStyle = g > 0.2 ? "#e0ba6e" : "rgba(216, 200, 224, 0.52)";
          ctx.font = `600 9px "Inter", sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(strNames[s], topX, dockTop + 10);
        }

        // 7) Graceful Violin / Cello Bow (활) gliding horizontally across the sounding point between fingerboard & bridge
        const bowDir = st.nextTargetBunchIndex % 2 === 0 ? 1 : -1;
        const bowSlide = bowDir * (1 - maxStrGlow) * (boardW * 0.34);
        const bowLen = lowerW * 2.2;
        const bowStartX = cx - bowLen * 0.5 + bowSlide;
        const bowEndX = bowStartX + bowLen;

        ctx.strokeStyle = `rgba(246, 236, 212, ${0.46 + maxStrGlow * 0.5})`;
        ctx.lineWidth = 2.2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(bowStartX + 10, bowY + 3);
        ctx.lineTo(bowEndX - 10, bowY + 3);
        ctx.stroke();

        ctx.strokeStyle = "#94502c";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bowStartX, bowY - 2);
        ctx.lineTo(bowEndX, bowY - 2);
        ctx.stroke();

        ctx.fillStyle = "#18121c";
        ctx.beginPath();
        ctx.roundRect(bowEndX - 18, bowY - 4, 18, 9, 2);
        ctx.fill();
        ctx.restore();

        drawRecitalFinaleTapestry(isMobile);
        st.djRipples = [];
      } else if (bgCanvasRef.current) {
        ctx.drawImage(bgCanvasRef.current, 0, 0, w, h);
      } else {
        ctx.fillStyle = "#04080a";
        ctx.fillRect(0, 0, w, h);
      }

      // 2.5) Concert-Hall Dynamic Stage Lighting by Phrase Tempo (Fast = Warm Amber/Rose, Steady = Original Teal, Slow = Deep Indigo)

      const curTempo = localTempoMs[safeTargetIdx] ?? 400;
      const prevZone = tempoZoneRef.current;
      // Hysteresis (±45ms deadband) so tempo zones only shift on genuine musical section changes
      let nextZone: "slow" | "steady" | "fast" = prevZone;
      if (prevZone === "fast") {
        if (curTempo >= 490) nextZone = "slow";
        else if (curTempo > 350) nextZone = "steady";
      } else if (prevZone === "slow") {
        if (curTempo < 305) nextZone = "fast";
        else if (curTempo < 435) nextZone = "steady";
      } else {
        if (curTempo < 305) nextZone = "fast";
        else if (curTempo >= 490) nextZone = "slow";
      }
      if (nextZone !== prevZone) {
        tempoZoneRef.current = nextZone;
        setTempoZone(nextZone);
      }

      const targetFast = !st.isCompleted && nextZone === "fast" ? 1 : 0;
      const targetSlow = !st.isCompleted && nextZone === "slow" ? 1 : 0;
      const moodLerp = 1 - Math.exp(-dt * 0.0028);
      fastMood += (targetFast - fastMood) * moodLerp;
      slowMood += (targetSlow - slowMood) * moodLerp;

      if (fastMood > 0.01 && !isInstrumentStageTheme) {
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

      if (slowMood > 0.01 && !isInstrumentStageTheme) {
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
          const isMobile = w < 640;
          const marginX = w * (isMobile ? 0.08 - finaleExpand * 0.02 : 0.14 - finaleExpand * 0.03);
          const scoreW = w - marginX * 2;
          const miniTop = h - 68;
          const miniH = 34;
          const finaleTop = isMobile ? h * 0.12 : h * 0.14;
          const finaleH = isMobile ? h * 0.2 : h * 0.27;

          const curTop = miniTop + (finaleTop - miniTop) * finaleExpand;
          const curH = miniH + (finaleH - miniH) * finaleExpand;
          const stepCount = Math.max(1, st.bunchPositions.length);
          const avgGapPx = scoreW / stepCount;
          const mobileMiniR = Math.max(1.0, Math.min(1.8, avgGapPx * 0.34));
          const mobileFinaleR = Math.max(1.35, Math.min(2.6, avgGapPx * 0.36));
          const dotScale = 1 + finaleExpand * 1.85;

          ctx.save();
          if (isMobile && finaleExpand > 0.15) {
            ctx.globalCompositeOperation = "source-over";
          }

          for (const d of st.miniDots) {
            const played = st.isCompleted || d.bunchIndex < st.nextTargetBunchIndex;
            const dx = marginX + d.normX * scoreW;
            const dy = curTop + d.normY * curH;
            const r = isMobile
              ? (mobileMiniR + finaleExpand * (mobileFinaleR - mobileMiniR)) *
              (d.radius > 2.3 ? 1.1 : 0.9)
              : d.radius * dotScale;

            if (played) {
              const [cr, cg, cb] = PARLIAMENT_NOTES[d.tintIndex];
              const shimmer =
                finaleExpand > 0.1
                  ? (isMobile ? 0.74 : 0.56) + 0.18 * Math.sin(now * 0.0016 + d.normX * 7)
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
          ctx.restore();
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

        // Optional Center Guide Line for Recital Bar (user-toggleable in Settings)
        if (showPipesGuideLineRef.current && !st.isCompleted) {
          const guideTop = h * 0.26;
          const guideBot = h * 0.8;
          ctx.save();
          ctx.globalCompositeOperation = "source-over";
          const gLine = ctx.createLinearGradient(centerX, guideTop, centerX, guideBot);
          gLine.addColorStop(0, "rgba(216, 192, 138, 0)");
          gLine.addColorStop(0.15, "rgba(216, 192, 138, 0.36)");
          gLine.addColorStop(0.5, "rgba(244, 224, 174, 0.56)");
          gLine.addColorStop(0.85, "rgba(216, 192, 138, 0.36)");
          gLine.addColorStop(1, "rgba(216, 192, 138, 0)");
          ctx.strokeStyle = gLine;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(centerX, guideTop);
          ctx.lineTo(centerX, guideBot);
          ctx.stroke();

          // Subtle champagne diamond anchor at the top of the center guide line
          ctx.fillStyle = "rgba(244, 224, 174, 0.72)";
          ctx.beginPath();
          ctx.moveTo(centerX, guideTop + 4);
          ctx.lineTo(centerX + 4, guideTop + 8);
          ctx.lineTo(centerX, guideTop + 12);
          ctx.lineTo(centerX - 4, guideTop + 8);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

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

        // 3) Unified Floating Pill-Bar Mini-Score (PC matches original; mobile avoids horizontal/vertical overlap)
        if (st.miniDots.length > 0) {
          const isMobile = w < 640;
          const marginX = w * (isMobile ? 0.08 - finaleExpand * 0.02 : 0.14 - finaleExpand * 0.03);
          const scoreW = w - marginX * 2;
          const miniTop = h - 68;
          const miniH = 34;
          const finaleTop = isMobile ? h * 0.12 : h * 0.14;
          const finaleH = isMobile ? h * 0.2 : h * 0.27;

          const curTop = miniTop + (finaleTop - miniTop) * finaleExpand;
          const curH = miniH + (finaleH - miniH) * finaleExpand;
          const stepCount = Math.max(1, st.bunchPositions.length);
          const avgGapPx = scoreW / stepCount;
          const mobileMiniBarW = Math.max(1.1, Math.min(1.9, avgGapPx * 0.42));
          const mobileFinaleBarW = Math.max(1.4, Math.min(2.6, avgGapPx * 0.44));
          const barW = isMobile
            ? mobileMiniBarW + finaleExpand * (mobileFinaleBarW - mobileMiniBarW)
            : 2.6 + finaleExpand * 2.4;
          const baseBarH = isMobile ? 6.0 + finaleExpand * 4.5 : 7.5 + finaleExpand * 12;

          ctx.save();
          if (isMobile && finaleExpand > 0.15) {
            ctx.globalCompositeOperation = "source-over";
          }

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
                  ? (isMobile ? 0.74 : 0.62) + 0.18 * Math.sin(now * 0.0016 + d.normX * 7)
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
          ctx.restore();
        }
      }

      ctx.restore();

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [payload]);

  const handleEnterStage = async () => {
    if (hasEnteredStageRef.current || isUnlockingAudio) return;
    setIsUnlockingAudio(true);
    try {
      const engine = engineRef.current;
      if (engine) {
        await engine.init(0);
        setAudioReady(true);
        await engine.loadSalamanderSamples(undefined, (loaded, total) => {
          setSampleProgress({ loaded, total });
        });
      }
    } finally {
      setIsUnlockingAudio(false);
      setHasEnteredStage(true);
    }
  };
  const handleEnterStageRef = useRef(handleEnterStage);
  handleEnterStageRef.current = handleEnterStage;

  const ensureAudioReady = async () => {
    const engine = engineRef.current;
    if (!engine) return;
    await engine.init(0);
    if (!audioReady) {
      setAudioReady(true);
      // Decode samples asynchronously in background so the very first tap plays with 0ms delay!
      void engine.loadSalamanderSamples(undefined, (loaded, total) => {
        setSampleProgress({ loaded, total });
      });
    }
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
      const ok = engine.triggerNextStep(undefined);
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

  const triggerTouchAt = (clientX: number, clientY: number) => {
    if (!hasEnteredStageRef.current) return;
    if (perfRef.current.isCompleted) return;
    if (isAutoPlayingRef.current) stopAutoPlay();
    const engine = engineRef.current;
    if (!engine) return;
    const verdict = engine.evaluatePointerDown({ clientX, clientY });
    if (!verdict.accepted) return;

    if (audioReady) {
      engine.triggerNextStep(verdict.dynamicScale);
    } else {
      const scale = verdict.dynamicScale;
      void ensureAudioReady().then(() => {
        engineRef.current?.triggerNextStep(scale);
      });
    }
  };

  // Track last native touchstart timestamp so pointerdown(touch) never double-fires on touchscreens
  // while still working 100% on pointer-only touch monitors (e.g. Windows/webOS touch drivers without touchstart)
  const lastTouchStartMsRef = useRef(0);

  // Native non-passive touchstart & touchmove listeners (Touch Pianist style):
  // Blocks LG webOS / iOS / Android pinch-zoom & multi-touch gesture hijacking and fires every new finger immediately!
  const triggerTouchAtRef = useRef(triggerTouchAt);
  triggerTouchAtRef.current = triggerTouchAt;

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const onTouchStart = (e: TouchEvent) => {
      if (!hasEnteredStageRef.current || perfRef.current.isCompleted) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-hud='true']")) return;
      lastTouchStartMsRef.current = performance.now();
      // Prevent browser multi-touch pinch-zoom / scroll / long-press from stealing two-hand touches
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i += 1) {
        const t = e.changedTouches[i];
        triggerTouchAtRef.current(t.clientX, t.clientY);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!hasEnteredStageRef.current || perfRef.current.isCompleted) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-hud='true']")) return;
      e.preventDefault();
    };

    const onTouchEnd = () => {
      for (const nv of perfRef.current.notes) {
        if (nv.isPlayed && nv.emitParticlesAllowed && !nv.holdUntilPedalReset && nv.durationMs <= 350) {
          nv.emitParticlesAllowed = false;
        }
      }
    };

    el.addEventListener("touchstart", onTouchStart, { passive: false });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, []);

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only skip pointerdown(touch) when native touchstart just handled it (supports BOTH touchstart & pointer-only touchscreens!)
    if (e.pointerType === "touch" && performance.now() - lastTouchStartMsRef.current < 500) {
      return;
    }
    if (perfRef.current.isCompleted) return;
    if ((e.target as HTMLElement).closest("[data-hud='true']")) return;
    triggerTouchAt(e.clientX, e.clientY);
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
    activeSongMeta,
    activeAmazingGraceLyric,
  };

  return (
    <div
      ref={stageRef}
      onPointerDown={handleStagePointerDown}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={handleStagePointerUp}
      style={{ touchAction: "none" }}
      className="relative h-[100dvh] w-screen overflow-hidden bg-[#04080a] text-slate-100 select-none"
    >
      <canvas ref={canvasRef} className="fixed inset-0 h-full w-full" />

      {/* Refined Floating Top Bar (clean 2-row on mobile, balanced single-row on PC) */}
      <header
        data-hud="true"
        className={`fixed inset-x-0 top-0 z-20 flex flex-col gap-2 px-3.5 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] transition-opacity duration-700 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5 sm:py-3.5 ${isCompleted ? "opacity-35 hover:opacity-100" : "opacity-100"
          }`}
      >
        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
          <select
            value={selectedSongId}
            onChange={(e) => setSelectedSongId(e.target.value)}
            className="h-9 w-full min-w-0 truncate rounded-full border border-white/15 bg-[#061620]/80 px-3.5 text-xs font-medium text-slate-100 backdrop-blur-md outline-none transition hover:border-[#d8c08a]/40 focus:border-[#d8c08a]/65 sm:h-8 sm:w-auto sm:max-w-[240px] xl:max-w-[300px]"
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
          {/* Left group on mobile: Theme + Instrument */}
          <div className="flex items-center gap-1 sm:gap-2">
            <select
              value={visualTheme}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) =>
                setVisualTheme(
                  e.target.value as
                    | "concert"
                    | "pipes"
                    | "vinyl"
                    | "vinyl_3d"
                    | "rhythm_lane"
                    | "rhythm_3d"
                    | "harp"
                    | "vibraphone"
                    | "guitar"
                    | "brass"
                    | "drums"
                    | "drums_3d"
                    | "strings_bow",
                )
              }
              title="테마 선택"
              className="h-9 max-w-[126px] shrink-0 truncate rounded-full border border-white/15 bg-[#061620]/80 px-2.5 text-[11px] font-medium text-[#f4ead4] backdrop-blur-md outline-none transition hover:border-[#d8c08a]/50 focus:border-[#d8c08a]/65 sm:h-8 sm:max-w-[152px] sm:px-3 sm:text-xs"
            >
              <option value="vinyl">🎧 턴테이블</option>
              <option value="vinyl_3d">💎 3D 턴테이블</option>
              <option value="rhythm_lane">🎹 리듬 건반</option>
              <option value="rhythm_3d">💎 3D 리듬 건반</option>
              <option value="drums">🥁 드럼 패드</option>
              <option value="drums_3d">💎 3D 드럼 키트</option>
              <option value="harp">🎼 하프 현</option>
              <option value="vibraphone">✨ 비브라폰</option>
              <option value="guitar">🎸 기타 6현</option>
              <option value="strings_bow">🎻 현악기 활</option>
              <option value="brass">🎷 색소폰 브레스</option>
              <option value="concert">🎵 연주장</option>
              <option value="pipes">🎹 리사이틀 바</option>
            </select>

            <select
              value={soundMode}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setSoundMode(e.target.value as InstrumentSoundMode)}
              title="악기 음색 선택"
              className="h-9 max-w-[122px] shrink-0 truncate rounded-full border border-white/15 bg-[#061620]/80 px-2.5 text-[11px] font-medium text-[#f4ead4] backdrop-blur-md outline-none transition hover:border-[#d8c08a]/50 focus:border-[#d8c08a]/65 sm:h-8 sm:max-w-[156px] sm:px-3 sm:text-xs"
            >
              <option value="piano">🎹 그랜드 피아노 (기존)</option>
              <option value="splendid_piano">🎹 콘서트 그랜드 (신규)</option>
              <option value="guitar">🎸 클래식 기타</option>
              <option value="bass">🎸 프렛리스 베이스</option>
              <option value="harp">🎼 오케스트라 하프</option>
              <option value="vibraphone">✨ 비브라폰 (스튜디오)</option>
              <option value="marimba">🪵 마림바</option>
              <option value="celesta">🔔 첼레스타</option>
              <option value="strings">🎻 스트링 앙상블</option>
              <option value="cello">🎻 첼로</option>
              <option value="violin">🎻 바이올린</option>
              <option value="alto_sax">🎷 알토 색소폰</option>
              <option value="tenor_sax">🎷 테너 색소폰</option>
              <option value="soprano_sax">🎷 소프라노 색소폰</option>
              <option value="baritone_sax">🎷 바리톤 색소폰</option>
            </select>
            {instrumentLoading && (
              <span className="text-[10px] text-[#e4c88b]/80">…</span>
            )}
          </div>

          {/* Right group on mobile: Preview + Reset + Settings */}
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={handleToggleAutoPlay}
              className={`inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold backdrop-blur-md transition sm:h-8 sm:gap-1.5 sm:px-3.5 sm:text-xs ${isAutoPlaying
                ? "bg-[#d8c08a] text-[#090e12]"
                : "border border-white/15 bg-[#061620]/80 text-slate-100 hover:border-[#d8c08a]/50 hover:bg-[#0b2230]/90"
                }`}
            >
              {isAutoPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isAutoPlaying ? "정지" : "미리듣기"}</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-9 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#061620]/80 text-slate-200/80 backdrop-blur-md transition hover:border-[#d8c08a]/50 hover:text-white sm:h-8 sm:w-8"
              title="처음으로"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className={`inline-flex h-9 w-8 shrink-0 items-center justify-center rounded-full border backdrop-blur-md transition sm:h-8 sm:w-8 ${showSettings
                ? "border-[#d8c08a]/60 bg-[#d8c08a]/20 text-[#faf0d7]"
                : "border-white/15 bg-[#061620]/80 text-slate-200/80 hover:border-[#d8c08a]/50 hover:text-white"
                }`}
              title="접근성 · 음원 설정"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleUploadJson}
            className="hidden"
          />
        </div>
      </header>

      {/* Classical Sheet-Music Expression Marking */}
      {!isCompleted && !activeAmazingGraceLyric && (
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
              visualTheme === "rhythm_lane" || visualTheme === "rhythm_3d" ? (
                "음표가 아래 건반에 닿으면 톡 눌러보세요"
              ) : visualTheme === "harp" ? (
                "화면을 톡 눌러 하프 현을 튕겨 보세요"
              ) : visualTheme === "vibraphone" ? (
                "화면을 톡 눌러 비브라폰을 울려 보세요"
              ) : visualTheme === "guitar" ? (
                "화면을 톡 눌러 기타 줄을 뜯어 보세요"
              ) : visualTheme === "brass" ? (
                "화면을 톡 눌러 황금빛 숨결을 불어 보세요"
              ) : visualTheme === "drums" || visualTheme === "drums_3d" ? (
                "음표가 드럼에 닿으면 톡톡 두드려 보세요"
              ) : visualTheme === "strings_bow" ? (
                "음표가 현에 닿으면 톡 눌러 활을 그어 보세요"
              ) : visualTheme === "vinyl" || visualTheme === "vinyl_3d" ? (
                "레코드판을 톡톡 눌러 연주해 보세요"
              ) : (
                <>
                  <span className="sm:hidden">화면을 눌러 첫 음을 열어보세요</span>
                  <span className="hidden sm:inline">아무 키나 화면을 눌러 첫 음을 열어보세요</span>
                </>
              )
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
                <div className="font-medium text-white">리사이틀 기준선 표시</div>
                <div className="text-[11px] text-cyan-200/65">
                  리사이틀 바 중앙에 터치 기준선을 표시
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPipesGuideLine((v) => !v)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${showPipesGuideLine
                  ? "bg-[#d8c08a] text-[#090e12]"
                  : "border border-cyan-400/30 text-cyan-200/70"
                  }`}
              >
                {showPipesGuideLine ? "켜짐" : "꺼짐"}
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

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#062230]/60 px-3 py-2 text-slate-200 transition hover:border-[#d8c08a]/40 hover:text-white"
            >
              <Upload className="h-3.5 w-3.5 text-[#d8c08a]" />
              <span>커스텀 악보 (.json) 불러오기</span>
            </button>
          </div>
        </div>
      )}

      {/* Classical Concert-Hall Curtain Call */}
      {isCompleted && showFinaleCard && (
        <div
          data-hud="true"
          className="animate-recital-reveal fixed inset-x-0 bottom-0 z-30 flex flex-col items-center justify-end bg-gradient-to-t from-[#030608]/95 via-[#04090d]/82 to-transparent px-6 pb-7 pt-14 text-center sm:pb-14 sm:pt-32"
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
          </div>
        </div>
      )}

      {/* Concert-Hall Sing-Along Lyrics */}
      {activeAmazingGraceLyric && (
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

      {/* Touch Pianist-style Minimal Concert Loading & Start Overlay (unlocks AudioContext + decodes real piano samples before note 1) */}
      {!hasEnteredStage && (
        <div
          data-hud="true"
          role="button"
          tabIndex={0}
          onClick={() => {
            if (prefetchDone) void handleEnterStage();
          }}
          onTouchStart={(e) => {
            e.preventDefault();
            if (prefetchDone) void handleEnterStage();
          }}
          className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#06040b]/94 px-6 text-center backdrop-blur-xl transition-opacity duration-500 select-none"
        >
          <div className="flex w-full max-w-sm flex-col items-center">
            <div className="mb-3 flex items-center gap-3 text-[11px] tracking-[0.34em] text-[#d8c08a]/80 uppercase">
              <span className="h-px w-8 bg-gradient-to-r from-transparent to-[#d8c08a]/55" />
              <span className="font-recital italic">Touch Piano</span>
              <span className="h-px w-8 bg-gradient-to-l from-transparent to-[#d8c08a]/55" />
            </div>

            <h1 className="font-recital text-3xl font-normal tracking-wide text-[#f6efe2] sm:text-4xl">
              달빛의 정원
            </h1>
            <p className="font-recital mt-2 text-xs tracking-wider text-[#d8c08a]/75 sm:text-sm">
              {activeSongMeta.composer} — {activeSongMeta.title}
            </p>

            {/* Progress Bar */}
            <div className="mt-8 w-56 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-1 rounded-full bg-gradient-to-r from-[#b89452] via-[#e4c88b] to-[#f7ecd2] transition-all duration-300"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((sampleProgress.loaded / Math.max(1, sampleProgress.total)) * 100),
                  )}%`,
                }}
              />
            </div>

            <div className="mt-6 min-h-[54px] flex flex-col items-center justify-center">
              {!prefetchDone ? (
                <p className="font-mono text-xs tracking-widest text-[#e4c88b]/80">
                  그랜드 피아노 음원 불러오는 중 ·{" "}
                  {Math.min(
                    100,
                    Math.round((sampleProgress.loaded / Math.max(1, sampleProgress.total)) * 100),
                  )}
                  %
                </p>
              ) : isUnlockingAudio ? (
                <p className="font-recital text-sm tracking-widest text-[#f4e4bc] animate-pulse">
                  피아노 조율 중...
                </p>
              ) : (
                <div className="inline-flex items-center gap-2.5 rounded-full border border-[#d8c08a]/55 bg-[#d8c08a]/15 px-7 py-3 text-sm font-medium tracking-wide text-[#faf0d7] shadow-[0_0_28px_rgba(216,192,138,0.18)] transition hover:bg-[#d8c08a]/25">
                  <Play className="h-4 w-4 fill-[#e4c88b] text-[#e4c88b]" />
                  <span>화면을 터치해 시작하기</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Minimal Bottom Song Label (quietly sits below the Live Mini-Score during play) */}
      {!isCompleted && (
        <footer className="pointer-events-none fixed inset-x-0 bottom-3 z-10 flex items-center justify-center px-4">
          <div
            className={`inline-flex items-center gap-2 text-[11px] ${visualTheme === "rhythm_lane" ? "text-[#e6dcc6]/72" : "text-cyan-100/72"
              }`}
          >
            <Music
              className={`h-3 w-3 ${visualTheme === "rhythm_lane" ? "text-[#d8c08a]/85" : "text-lime-300/80"
                }`}
            />
            <span>{loadingSong ? "악보 불러오는 중..." : activeSongLabel}</span>
            <span
              className={`font-mono ${visualTheme === "rhythm_lane" ? "text-[#d8c08a]/60" : "text-cyan-200/58"
                }`}
            >
              · {Math.min(100, Math.round((currentStepIdx / Math.max(1, totalSteps)) * 100))}%
            </span>
          </div>
        </footer>
      )}
    </div>
  );
};
