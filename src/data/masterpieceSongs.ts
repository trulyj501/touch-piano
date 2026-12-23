import type {
  BalladStepsPayload,
  FollowerEvent,
  MusicStep,
  StepNote,
} from "../audio/BalladTouchEngine";

export interface MasterpieceSong {
  id: string;
  title: string;
  composer: string;
  subtitle: string;
  payload: BalladStepsPayload;
}

function makeNote(
  midi: number,
  velocity: number,
  durationMs: number,
  holdUntilPedalReset = false,
): StepNote {
  return { midi, velocity, durationMs, holdUntilPedalReset };
}

type DirectTapEvent = {
  notes: StepNote[];
  followers?: FollowerEvent[];
  dtMs: number; // musical duration until the next tap (used for visual spacing & auto-play)
  pedalReset?: boolean;
  pedalReleaseMs?: number;
};

/**
 * Compiles pure 1-tap = 1-event (followers: []) concert piano scores,
 * identical in tactile control and rubato freedom to Moonlight Sonata.
 */
function compileDirectScore(events: DirectTapEvent[]): BalladStepsPayload {
  const steps: MusicStep[] = [];
  let currentMs = 0;

  events.forEach((ev, idx) => {
    steps.push({
      stepIndex: idx,
      timeMs: currentMs,
      anchor: { notes: ev.notes },
      followers: ev.followers ?? [],
      pedalReset: ev.pedalReset ?? false,
      pedalReleaseMs: ev.pedalReset ? (ev.pedalReleaseMs ?? 125) : 0,
    });
    currentMs += ev.dtMs;
  });

  return {
    profile: "ballad_arp",
    granularity: "beat",
    steps,
  };
}

/**
 * Helper for 3/4 Waltz bars: emits 1-tap-per-beat (or subdivided 8th-note melody taps)
 * so every single note is directly controlled by the player.
 */
interface WaltzBar {
  bass: number[];
  chord: number[];
  beats: Array<{
    melody?: number[];
    vel?: number;
    dur?: number;
    sub?: Array<{ melody: number[]; vel?: number; dur?: number }>;
  }>;
  beatMs?: number;
  pedalReset?: boolean;
}

function appendWaltzBars(out: DirectTapEvent[], bars: WaltzBar[], defaultBeatMs = 420): void {
  for (const bar of bars) {
    const bMs = bar.beatMs ?? defaultBeatMs;
    bar.beats.forEach((beat, bIdx) => {
      const notes: StepNote[] = [];
      if (bIdx === 0) {
        for (const b of bar.bass) {
          notes.push(makeNote(b, 0.66, bMs * 3.1, true));
        }
      } else {
        for (const c of bar.chord) {
          notes.push(makeNote(c, bIdx === 1 ? 0.44 : 0.40, bMs * 1.15, false));
        }
      }
      if (beat.melody) {
        for (const m of beat.melody) {
          notes.push(makeNote(m, beat.vel ?? 0.84, beat.dur ?? bMs * 1.5, false));
        }
      }

      const subCount = beat.sub ? beat.sub.length : 0;
      const firstDt = subCount > 0 ? Math.round(bMs / (subCount + 1)) : bMs;
      out.push({
        notes,
        dtMs: firstDt,
        pedalReset: bIdx === 0 && (bar.pedalReset ?? true),
        pedalReleaseMs: 120,
      });

      if (beat.sub) {
        for (const subEv of beat.sub) {
          out.push({
            notes: subEv.melody.map((m) =>
              makeNote(m, subEv.vel ?? 0.80, subEv.dur ?? Math.round(bMs * 0.9), false),
            ),
            dtMs: firstDt,
            pedalReset: false,
          });
        }
      }
    });
  }
}

/**
 * 1. 라라랜드 OST — Mia & Sebastian's Theme (F# Minor / A Major, 3/4 Waltz)
 * Pure 1-tap = 1-note/chord direct rubato score (~112 steps)
 */
function createMiaAndSebastiansTheme(): BalladStepsPayload {
  const out: DirectTapEvent[] = [];

  // Chord voicings
  const D = [57, 62, 66]; // A3 D4 F#4
  const Cs7 = [56, 61, 65]; // G#3 C#4 E#4
  const Fsm = [57, 61, 66]; // A3 C#4 F#4
  const Bm = [54, 59, 62]; // F#3 B3 D4
  const E7 = [56, 59, 64]; // G#3 B3 E4
  const A = [57, 61, 64]; // A3 C#4 E4

  // Section A: Delicate Music-Box Waltz Intro & Main Theme (slow, intimate)
  appendWaltzBars(
    out,
    [
      // Intro 2 bars (D -> C#7)
      { bass: [38, 50], chord: D, beats: [{ melody: [73], vel: 0.72 }, {}, {}] },
      { bass: [37, 49], chord: Cs7, beats: [{ melody: [73], vel: 0.72 }, {}, {}] },
      // Phrase 1: C#5 -> F#5 -> G#5 -> A5 -> G#5 -> F#5 -> C#5
      {
        bass: [38, 50],
        chord: D,
        beats: [
          { melody: [73], vel: 0.80 }, // C#5
          { melody: [78], vel: 0.84 }, // F#5
          { melody: [80], vel: 0.86 }, // G#5
        ],
      },
      {
        bass: [37, 49],
        chord: Cs7,
        beats: [
          { melody: [81], vel: 0.88, dur: 950 }, // A5
          { melody: [80], vel: 0.82 }, // G#5
          { melody: [78], vel: 0.80 }, // F#5
        ],
      },
      {
        bass: [42, 54],
        chord: Fsm,
        beats: [{ melody: [73], vel: 0.84, dur: 1300 }, {}, {}],
      },
      // Phrase 2: B4 -> D5 -> F#5 -> G#5 -> F#5 -> E5 -> D5 -> C#5
      {
        bass: [35, 47],
        chord: Bm,
        beats: [
          { melody: [71], vel: 0.80 }, // B4
          { melody: [74], vel: 0.84 }, // D5
          { melody: [78], vel: 0.86 }, // F#5
        ],
      },
      {
        bass: [40, 52],
        chord: E7,
        beats: [
          { melody: [80], vel: 0.88, dur: 920 }, // G#5
          { melody: [78], vel: 0.82 }, // F#5
          { melody: [76], vel: 0.80 }, // E5
        ],
      },
      {
        bass: [33, 45],
        chord: A,
        beats: [
          { melody: [74], vel: 0.84, dur: 820 }, // D5
          { melody: [73], vel: 0.82, dur: 820 }, // C#5
          {},
        ],
      },
      // Phrase 3: Rising emotional echo
      {
        bass: [38, 50],
        chord: D,
        beats: [
          { melody: [73], vel: 0.84 },
          { melody: [78], vel: 0.86 },
          { melody: [80], vel: 0.88 },
        ],
      },
      {
        bass: [37, 49],
        chord: Cs7,
        beats: [
          { melody: [81], vel: 0.90, dur: 950 },
          { melody: [83], vel: 0.92 }, // B5!
          { melody: [81], vel: 0.88 },
        ],
      },
      {
        bass: [42, 54],
        chord: Fsm,
        beats: [
          { melody: [80], vel: 0.88, dur: 880 }, // G#5
          { melody: [78], vel: 0.86, dur: 880 }, // F#5
          { melody: [73], vel: 0.82 },
        ],
      },
    ],
    440,
  );

  // Section B: Sweeping Romantic Waltz Swell (faster, passionate rubato, subdivided runs!)
  appendWaltzBars(
    out,
    [
      {
        bass: [38, 50],
        chord: D,
        beats: [
          { melody: [73, 85], vel: 0.90, sub: [{ melody: [78], vel: 0.78 }] },
          { melody: [78, 90], vel: 0.92, sub: [{ melody: [80], vel: 0.80 }] },
          { melody: [80, 92], vel: 0.94 },
        ],
      },
      {
        bass: [37, 49],
        chord: Cs7,
        beats: [
          { melody: [81, 93], vel: 0.95, dur: 950 },
          { melody: [80, 92], vel: 0.90 },
          { melody: [78, 90], vel: 0.88 },
        ],
      },
      {
        bass: [42, 54],
        chord: Fsm,
        beats: [
          { melody: [73, 85], vel: 0.90, sub: [{ melody: [76], vel: 0.78 }] },
          { melody: [78], vel: 0.84, sub: [{ melody: [81], vel: 0.86 }] },
          { melody: [85], vel: 0.90 },
        ],
      },
      {
        bass: [35, 47],
        chord: Bm,
        beats: [
          { melody: [74, 86], vel: 0.92, sub: [{ melody: [78], vel: 0.80 }] },
          { melody: [81], vel: 0.88 },
          { melody: [78], vel: 0.84 },
        ],
      },
      {
        bass: [40, 52],
        chord: E7,
        beats: [
          { melody: [76, 88], vel: 0.92, sub: [{ melody: [80], vel: 0.82 }] },
          { melody: [83], vel: 0.90 },
          { melody: [80], vel: 0.86 },
        ],
      },
      {
        bass: [33, 45],
        chord: A,
        beats: [
          { melody: [81], vel: 0.92, dur: 880 },
          { melody: [76], vel: 0.84 },
          { melody: [73], vel: 0.82 },
        ],
      },
      {
        bass: [38, 50],
        chord: D,
        beats: [
          { melody: [74], vel: 0.88, dur: 820 },
          { melody: [73], vel: 0.86, dur: 820 },
          { melody: [71], vel: 0.84 },
        ],
      },
      {
        bass: [37, 49],
        chord: Cs7,
        beats: [
          { melody: [73], vel: 0.88, dur: 950 },
          { melody: [68], vel: 0.78 },
          { melody: [71], vel: 0.80 },
        ],
      },
    ],
    355,
  );

  // Section C: Intimate Music-Box Return & F#m Resolution
  appendWaltzBars(
    out,
    [
      {
        bass: [38, 50],
        chord: D,
        beats: [
          { melody: [73], vel: 0.78 },
          { melody: [78], vel: 0.80 },
          { melody: [80], vel: 0.82 },
        ],
      },
      {
        bass: [37, 49],
        chord: Cs7,
        beats: [
          { melody: [81], vel: 0.84, dur: 1050 },
          { melody: [80], vel: 0.78 },
          { melody: [78], vel: 0.76 },
        ],
      },
    ],
    470,
  );

  // Final slow arpeggiated F#m9 resolution
  const finalArp = [42, 49, 54, 57, 61, 66, 73];
  finalArp.forEach((m, i) => {
    out.push({
      notes: [makeNote(m, i === 0 ? 0.68 : 0.62 + i * 0.03, 3800, true)],
      dtMs: i === finalArp.length - 1 ? 1200 : 210,
      pedalReset: i === 0,
      pedalReleaseMs: 140,
    });
  });

  return compileDirectScore(out);
}

/**
 * 2. 히사이시 조 — 인생의 회전목마 (Merry-Go-Round of Life, G Minor, 3/4 Waltz)
 * Pure 1-tap = 1-note/chord direct rubato score (~118 steps)
 */
function createMerryGoRoundOfLife(): BalladStepsPayload {
  const out: DirectTapEvent[] = [];

  const Gm = [55, 58, 62]; // G3 Bb3 D4
  const Cm = [55, 60, 63]; // G3 C4 Eb4
  const F7 = [53, 57, 63]; // F3 A3 Eb4
  const Bb = [53, 58, 62]; // F3 Bb3 D4
  const Eb = [55, 58, 63]; // G3 Bb3 Eb4
  const D7 = [54, 57, 60]; // F#3 A3 C4

  // Section A: Iconic Rubato Intro (D4 -> G4 -> Bb4 -> D5 -> C5 -> Bb4 -> A4 -> Bb4 -> G4)
  const introNotes: Array<{ midi: number[]; dt: number; vel: number; reset?: boolean }> = [
    { midi: [62], dt: 460, vel: 0.74, reset: true }, // D4
    { midi: [67], dt: 460, vel: 0.78 }, // G4
    { midi: [70], dt: 460, vel: 0.82 }, // Bb4
    { midi: [43, 55, 74], dt: 820, vel: 0.88, reset: true }, // Gm + D5
    { midi: [72], dt: 420, vel: 0.82 }, // C5
    { midi: [70], dt: 420, vel: 0.80 }, // Bb4
    { midi: [38, 50, 69], dt: 740, vel: 0.86, reset: true }, // D7 + A4
    { midi: [70], dt: 420, vel: 0.82 }, // Bb4
    { midi: [43, 55, 67], dt: 920, vel: 0.84, reset: true }, // Gm + G4
  ];
  for (const n of introNotes) {
    out.push({
      notes: n.midi.map((m, idx) =>
        makeNote(m, idx === n.midi.length - 1 ? n.vel : 0.64, Math.max(950, n.dt * 2.2), m <= 55),
      ),
      dtMs: n.dt,
      pedalReset: n.reset ?? false,
      pedalReleaseMs: 120,
    });
  }

  // Section B: Authentic Main 3/4 Waltz Theme (D-G-Bb-D | C-Bb-A-Bb-G | G-Bb-D-G | G-F-Eb-F-D | Eb-D-C-A-G)
  appendWaltzBars(
    out,
    [
      // Bar 1: Gm (D4 - G4 - Bb4)
      {
        bass: [43],
        chord: Gm,
        beats: [
          { melody: [62], vel: 0.80 }, // D4
          { melody: [67], vel: 0.84 }, // G4
          { melody: [70], vel: 0.86 }, // Bb4
        ],
      },
      // Bar 2: Gm (D5 — C5)
      {
        bass: [43],
        chord: Gm,
        beats: [
          { melody: [74], vel: 0.90, dur: 960 }, // D5 (held)
          {},
          { melody: [72], vel: 0.84 }, // C5
        ],
      },
      // Bar 3: Cm (Bb4 - A4 - Bb4)
      {
        bass: [48],
        chord: Cm,
        beats: [
          { melody: [70], vel: 0.86 }, // Bb4
          { melody: [69], vel: 0.82 }, // A4
          { melody: [70], vel: 0.84 }, // Bb4
        ],
      },
      // Bar 4: Gm (G4 —)
      {
        bass: [43],
        chord: Gm,
        beats: [
          { melody: [67], vel: 0.86, dur: 1120 }, // G4
          {},
          {},
        ],
      },
      // Bar 5: Gm (G4 - Bb4 - D5) — iconic soaring climb!
      {
        bass: [43],
        chord: Gm,
        beats: [
          { melody: [67], vel: 0.84 }, // G4
          { melody: [70], vel: 0.86 }, // Bb4
          { melody: [74], vel: 0.90 }, // D5
        ],
      },
      // Bar 6: Cm (G5 — G5)
      {
        bass: [48],
        chord: Cm,
        beats: [
          { melody: [79], vel: 0.92, dur: 960 }, // G5!
          {},
          { melody: [79], vel: 0.86 }, // G5
        ],
      },
      // Bar 7: Cm -> F7 (F5 - Eb5 - F5)
      {
        bass: [41],
        chord: F7,
        beats: [
          { melody: [77], vel: 0.88 }, // F5
          { melody: [75], vel: 0.84 }, // Eb5
          { melody: [77], vel: 0.86 }, // F5
        ],
      },
      // Bar 8: Bb (D5 — Bb4)
      {
        bass: [46],
        chord: Bb,
        beats: [
          { melody: [74], vel: 0.90, dur: 1020 }, // D5
          {},
          { melody: [70], vel: 0.82 }, // Bb4
        ],
      },
      // Bar 9: Eb (Eb5 - D5 - C5)
      {
        bass: [39, 51],
        chord: Eb,
        beats: [
          { melody: [75], vel: 0.88 }, // Eb5
          { melody: [74], vel: 0.84 }, // D5
          { melody: [72], vel: 0.84 }, // C5
        ],
      },
      // Bar 10: Cm (C5 - Bb4 - A4)
      {
        bass: [48],
        chord: Cm,
        beats: [
          { melody: [72], vel: 0.86 }, // C5
          { melody: [70], vel: 0.82 }, // Bb4
          { melody: [69], vel: 0.82 }, // A4
        ],
      },
      // Bar 11: D7 (A4 — F#4)
      {
        bass: [38, 50],
        chord: D7,
        beats: [
          { melody: [69], vel: 0.88, dur: 920 }, // A4
          {},
          { melody: [66], vel: 0.84 }, // F#4
        ],
      },
      // Bar 12: Gm (G4 —)
      {
        bass: [43],
        chord: Gm,
        beats: [{ melody: [67], vel: 0.88, dur: 1180 }, {}, {}],
      },
    ],
    350,
  );

  // Section C: Grand Spinning Carousel Climax (High-Octave Reprise of the Authentic Theme!)
  appendWaltzBars(
    out,
    [
      // Bar 13: Gm (D5 - G5 - Bb5)
      {
        bass: [43],
        chord: Gm,
        beats: [
          { melody: [74], vel: 0.88 }, // D5
          { melody: [79], vel: 0.90 }, // G5
          { melody: [82], vel: 0.92 }, // Bb5
        ],
      },
      // Bar 14: Gm (D6 — C6)
      {
        bass: [43],
        chord: Gm,
        beats: [
          { melody: [74, 86], vel: 0.95, dur: 960 }, // D6!
          {},
          { melody: [72, 84], vel: 0.90 }, // C6
        ],
      },
      // Bar 15: Cm (Bb5 - A5 - Bb5)
      {
        bass: [48],
        chord: Cm,
        beats: [
          { melody: [70, 82], vel: 0.92 }, // Bb5
          { melody: [69, 81], vel: 0.88 }, // A5
          { melody: [70, 82], vel: 0.90 }, // Bb5
        ],
      },
      // Bar 16: Gm (G5 - Bb5 - D6)
      {
        bass: [43],
        chord: Gm,
        beats: [
          { melody: [67, 79], vel: 0.92 }, // G5
          { melody: [70, 82], vel: 0.92 }, // Bb5
          { melody: [74, 86], vel: 0.94 }, // D6
        ],
      },
      // Bar 17: Cm (G6 — F6)
      {
        bass: [48],
        chord: Cm,
        beats: [
          { melody: [79, 91], vel: 0.96, dur: 960 }, // G6 Climax!
          {},
          { melody: [77, 89], vel: 0.92 }, // F6
        ],
      },
      // Bar 18: F7 (Eb6 - F6 - D6)
      {
        bass: [41],
        chord: F7,
        beats: [
          { melody: [75, 87], vel: 0.92 }, // Eb6
          { melody: [77, 89], vel: 0.90 }, // F6
          { melody: [74, 86], vel: 0.92 }, // D6
        ],
      },
      // Bar 19: Eb (Eb5 - D5 - C5)
      {
        bass: [39, 51],
        chord: Eb,
        beats: [
          { melody: [75], vel: 0.90 }, // Eb5
          { melody: [74], vel: 0.88 }, // D5
          { melody: [72], vel: 0.88 }, // C5
        ],
      },
      // Bar 20: D7 (A4 - C5 - F#4)
      {
        bass: [38, 50],
        chord: D7,
        beats: [
          { melody: [69, 81], vel: 0.92, dur: 920 }, // A5
          { melody: [72, 84], vel: 0.88 }, // C6
          { melody: [66, 78], vel: 0.90 }, // F#5
        ],
      },
      // Bar 21: Grand Gm Finale
      {
        bass: [31, 43],
        chord: Gm,
        beats: [
          { melody: [67, 79], vel: 0.94, dur: 3200 }, // Grand Gm Finale!
        ],
      },
    ],
    340,
  );

  return compileDirectScore(out);
}

/**
 * 3. 에릭 사티 — 짐노페디 1번 (Gymnopédie No. 1, D Major, 3/4 Lent et douloureux)
 * Authentic Satie pendulum bass + lush 7th chords + floating melody (~108 steps)
 */
function createGymnopedieNo1(): BalladStepsPayload {
  const out: DirectTapEvent[] = [];
  const Gmaj7 = [59, 62, 66]; // B3 D4 F#4
  const Dmaj7 = [57, 61, 66]; // A3 C#4 F#4
  const Fsm7 = [57, 61, 64]; // A3 C#4 E4
  const Bm = [54, 59, 62]; // F#3 B3 D4
  const Em7 = [55, 59, 62]; // G3 B3 D4
  const A7 = [55, 61, 64]; // G3 C#4 E4
  const D = [54, 57, 62]; // F#3 A3 D4

  appendWaltzBars(
    out,
    [
      // Intro: 4-bar hypnotic Gmaj7 <-> Dmaj7 pendulum
      { bass: [43], chord: Gmaj7, beats: [{}, {}, {}] },
      { bass: [38], chord: Dmaj7, beats: [{}, {}, {}] },
      { bass: [43], chord: Gmaj7, beats: [{}, {}, {}] },
      { bass: [38], chord: Dmaj7, beats: [{}, {}, {}] },

      // Main Theme A: F#5 -> A5 -> G5 -> F#5 -> C#5 -> B4 -> C#5 -> D5 -> A4
      {
        bass: [43],
        chord: Gmaj7,
        beats: [
          {},
          { melody: [78], vel: 0.80, dur: 1100 }, // F#5
          { melody: [81], vel: 0.82, dur: 1100 }, // A5
        ],
      },
      {
        bass: [38],
        chord: Dmaj7,
        beats: [
          { melody: [79], vel: 0.82, dur: 1100 }, // G5
          { melody: [78], vel: 0.80, dur: 1100 }, // F#5
          { melody: [73], vel: 0.78, dur: 1100 }, // C#5
        ],
      },
      {
        bass: [43],
        chord: Gmaj7,
        beats: [
          { melody: [71], vel: 0.78, dur: 1100 }, // B4
          { melody: [73], vel: 0.80, dur: 1100 }, // C#5
          { melody: [74], vel: 0.82, dur: 1100 }, // D5
        ],
      },
      {
        bass: [38],
        chord: Dmaj7,
        beats: [{ melody: [69], vel: 0.78, dur: 2400 }, {}, {}], // A4
      },

      // Repeat with F#4 sigh
      {
        bass: [43],
        chord: Gmaj7,
        beats: [{ melody: [66], vel: 0.76, dur: 2400 }, {}, {}], // F#4
      },
      {
        bass: [38],
        chord: Dmaj7,
        beats: [{}, {}, {}],
      },
      {
        bass: [43],
        chord: Gmaj7,
        beats: [
          {},
          { melody: [78], vel: 0.80, dur: 1100 },
          { melody: [81], vel: 0.82, dur: 1100 },
        ],
      },
      {
        bass: [38],
        chord: Dmaj7,
        beats: [
          { melody: [79], vel: 0.82, dur: 1100 },
          { melody: [78], vel: 0.80, dur: 1100 },
          { melody: [73], vel: 0.78, dur: 1100 },
        ],
      },
      {
        bass: [43],
        chord: Gmaj7,
        beats: [
          { melody: [71], vel: 0.78, dur: 1100 },
          { melody: [73], vel: 0.80, dur: 1100 },
          { melody: [74], vel: 0.82, dur: 1100 },
        ],
      },
      {
        bass: [38],
        chord: Dmaj7,
        beats: [{ melody: [69], vel: 0.78, dur: 2200 }, {}, {}],
      },

      // Section B: Poignant Modal Drift (F#m7 -> Bm -> Em7 -> A7 -> Dmaj7)
      {
        bass: [42],
        chord: Fsm7,
        beats: [{ melody: [73], vel: 0.80, dur: 2000 }, {}, {}], // C#5
      },
      {
        bass: [35],
        chord: Bm,
        beats: [{ melody: [78], vel: 0.82, dur: 2000 }, {}, {}], // F#5
      },
      {
        bass: [40],
        chord: Em7,
        beats: [
          { melody: [76], vel: 0.82, dur: 1100 }, // E5
          { melody: [74], vel: 0.80, dur: 1100 }, // D5
          { melody: [71], vel: 0.78, dur: 1100 }, // B4
        ],
      },
      {
        bass: [33],
        chord: A7,
        beats: [
          { melody: [73], vel: 0.80, dur: 1400 }, // C#5
          { melody: [74], vel: 0.80, dur: 1100 }, // D5
          { melody: [76], vel: 0.82, dur: 1100 }, // E5
        ],
      },
      {
        bass: [38],
        chord: Dmaj7,
        beats: [{ melody: [78], vel: 0.82, dur: 2200 }, {}, {}], // F#5
      },
      {
        bass: [43],
        chord: Gmaj7,
        beats: [
          { melody: [74], vel: 0.80, dur: 1100 }, // D5
          { melody: [71], vel: 0.78, dur: 1100 }, // B4
          { melody: [69], vel: 0.76, dur: 1100 }, // A4
        ],
      },
      {
        bass: [40],
        chord: Em7,
        beats: [{ melody: [71], vel: 0.78, dur: 1800 }, {}, { melody: [69], vel: 0.76 }],
      },
      {
        bass: [33],
        chord: A7,
        beats: [{ melody: [67], vel: 0.76, dur: 1800 }, {}, { melody: [64], vel: 0.74 }],
      },
      // Serene D Major / Dmaj7 Finale
      {
        bass: [38, 50],
        chord: D,
        beats: [{ melody: [66, 74], vel: 0.80, dur: 3800 }],
      },
    ],
    560,
  );

  return compileDirectScore(out);
}

/**
 * 4. 파헬벨 — 캐논 변주곡 (Canon in D, 4/4)
 * Progressive fine-motor journey: Slow singing theme -> Flowing 8ths -> Sparkling arpeggio climax (~126 steps)
 */
function createCanonInD(): BalladStepsPayload {
  const out: DirectTapEvent[] = [];

  // Iconic 8-chord Pachelbel ground bass cycle: D - A - Bm - F#m - G - D - G - A
  const cycle = [
    { bass: [38, 50], chord: [57, 62, 66] }, // D
    { bass: [33, 45], chord: [57, 61, 64] }, // A
    { bass: [35, 47], chord: [54, 59, 62] }, // Bm
    { bass: [30, 42], chord: [54, 57, 61] }, // F#m
    { bass: [31, 43], chord: [55, 59, 62] }, // G
    { bass: [38, 50], chord: [54, 57, 62] }, // D
    { bass: [31, 43], chord: [55, 59, 62] }, // G
    { bass: [33, 45], chord: [57, 61, 64] }, // A
  ];

  // Variation 1: Warm-up Singing Theme (2 taps per chord: beat 1 + beat 2)
  const var1Mel = [
    [78, 76], // F#5 -> E5 (D -> A)
    [76, 74],
    [74, 73], // D5 -> C#5 (Bm -> F#m)
    [73, 71],
    [71, 69], // B4 -> A4 (G -> D)
    [69, 71],
    [71, 73], // B4 -> C#5 (G -> A)
    [73, 76],
  ];
  cycle.forEach((c, idx) => {
    const [m1, m2] = var1Mel[idx];
    out.push({
      notes: [
        ...c.bass.map((b) => makeNote(b, 0.66, 1600, true)),
        ...c.chord.map((ch) => makeNote(ch, 0.44, 1100, false)),
        makeNote(m1, 0.84, 1200, false),
      ],
      dtMs: 580,
      pedalReset: true,
      pedalReleaseMs: 120,
    });
    out.push({
      notes: [makeNote(m2, 0.80, 900, false)],
      dtMs: 580,
      pedalReset: false,
    });
  });

  // Variation 2: Flowing 8th-Note Melodic Weaving (4 taps per chord = 32 steps)
  const var2Runs: number[][] = [
    [78, 74, 78, 81], // D: F#5 D5 F#5 A5
    [76, 73, 76, 81], // A: E5 C#5 E5 A5
    [74, 71, 74, 78], // Bm: D5 B4 D5 F#5
    [73, 69, 73, 78], // F#m: C#5 A4 C#5 F#5
    [71, 67, 71, 74], // G: B4 G4 B4 D5
    [69, 66, 69, 74], // D: A4 F#4 A4 D5
    [71, 74, 79, 78], // G: B4 D5 G5 F#5
    [76, 73, 76, 81], // A: E5 C#5 E5 A5
  ];
  cycle.forEach((c, idx) => {
    const run = var2Runs[idx];
    run.forEach((m, rIdx) => {
      const notes: StepNote[] = [];
      if (rIdx === 0) {
        notes.push(...c.bass.map((b) => makeNote(b, 0.68, 1500, true)));
        notes.push(makeNote(c.chord[0], 0.46, 950, false));
      } else if (rIdx === 2) {
        notes.push(...c.chord.map((ch) => makeNote(ch, 0.42, 700, false)));
      }
      notes.push(makeNote(m, rIdx === 0 ? 0.86 : 0.80, 720, false));
      out.push({
        notes,
        dtMs: 340,
        pedalReset: rIdx === 0,
        pedalReleaseMs: 115,
      });
    });
  });

  // Variation 3: Joyful Sparkling Climax (6 taps per chord = 48 steps)
  const var3Runs: number[][] = [
    [86, 85, 86, 78, 81, 86], // D
    [85, 81, 85, 88, 85, 81], // A
    [83, 81, 83, 78, 74, 78], // Bm
    [81, 78, 81, 85, 81, 78], // F#m
    [79, 78, 79, 74, 71, 74], // G
    [78, 74, 78, 81, 78, 74], // D
    [79, 83, 86, 83, 79, 83], // G
    [81, 85, 88, 85, 81, 76], // A
  ];
  cycle.forEach((c, idx) => {
    const run = var3Runs[idx];
    run.forEach((m, rIdx) => {
      const notes: StepNote[] = [];
      if (rIdx === 0) {
        notes.push(...c.bass.map((b) => makeNote(b, 0.72, 1600, true)));
      } else if (rIdx === 3) {
        notes.push(...c.chord.map((ch) => makeNote(ch, 0.46, 700, false)));
      }
      notes.push(makeNote(m, rIdx === 0 || rIdx === 2 ? 0.90 : 0.82, 620, false));
      out.push({
        notes,
        dtMs: 265,
        pedalReset: rIdx === 0,
        pedalReleaseMs: 110,
      });
    });
  });

  // Radiant Return & D Major Grand Finale
  const closing = [
    { bass: [38, 50], chord: [57, 62, 66], mel: 78, dt: 480 },
    { bass: [33, 45], chord: [57, 61, 64], mel: 76, dt: 480 },
    { bass: [35, 47], chord: [54, 59, 62], mel: 74, dt: 480 },
    { bass: [30, 42], chord: [54, 57, 61], mel: 73, dt: 480 },
    { bass: [31, 43], chord: [55, 59, 62], mel: 71, dt: 520 },
    { bass: [33, 45], chord: [57, 61, 64], mel: 73, dt: 580 },
    { bass: [38, 50], chord: [54, 57, 62, 66], mel: 74, dt: 1400 },
  ];
  closing.forEach((cl, i) => {
    const isLast = i === closing.length - 1;
    out.push({
      notes: [
        ...cl.bass.map((b) => makeNote(b, 0.72, isLast ? 3800 : 1200, true)),
        ...cl.chord.map((ch) => makeNote(ch, 0.50, isLast ? 3400 : 900, isLast)),
        makeNote(cl.mel, 0.88, isLast ? 3800 : 1100, isLast),
      ],
      dtMs: cl.dt,
      pedalReset: true,
      pedalReleaseMs: 130,
    });
  });

  return compileDirectScore(out);
}

/**
 * 5. 클로드 드뷔시 — 달빛 (Clair de Lune, Db Major, 9/8 Andante très expressif)
 * Pure 1-tap = 1-chord/arpeggio-note rubato masterpiece (~104 steps)
 */
function createClairDeLune(): BalladStepsPayload {
  const out: DirectTapEvent[] = [];

  // Section A: Iconic Impressionist Floating Thirds in Db Major (Db, Eb, F, Gb, Ab, Bb, C)
  const openingEvents: Array<{
    bass?: number[];
    top: number[];
    vel: number;
    dt: number;
    reset?: boolean;
  }> = [
    // Bar 1-2: F5+Ab5 -> Db5+F5
    { bass: [49, 56], top: [65, 68], vel: 0.68, dt: 640, reset: true },
    { top: [77, 80], vel: 0.76, dt: 780 }, // F5 Ab5
    { top: [73, 77], vel: 0.78, dt: 920 }, // Db5 F5
    // Bar 3-4: C5+Eb5 -> Db5+F5 -> C5+Eb5 -> Bb4+Db5
    { bass: [49, 56], top: [72, 75], vel: 0.76, dt: 540, reset: true },
    { top: [73, 77], vel: 0.78, dt: 460 },
    { top: [72, 75], vel: 0.74, dt: 520 },
    { top: [70, 73], vel: 0.76, dt: 880 }, // Bb4 Db5
    // Bar 5-6: C5+Eb5 -> Bb4+Db5 -> Ab4+C5 -> Bb4+Db5 -> Ab4+C5 -> Gb4+Bb4
    { bass: [42, 49], top: [72, 75], vel: 0.76, dt: 500, reset: true },
    { top: [70, 73], vel: 0.74, dt: 480 },
    { top: [68, 72], vel: 0.76, dt: 680 },
    { bass: [44, 51], top: [70, 73], vel: 0.76, dt: 480, reset: true },
    { top: [68, 72], vel: 0.74, dt: 480 },
    { top: [66, 70], vel: 0.76, dt: 780 },
    // Bar 7-8: F4+Ab4 -> Gb4+Bb4 -> F4+Ab4 -> Eb4+Gb4 -> F4+Ab4
    { bass: [37, 44], top: [65, 68], vel: 0.74, dt: 560, reset: true },
    { top: [66, 70], vel: 0.76, dt: 480 },
    { top: [65, 68], vel: 0.72, dt: 540 },
    { bass: [39, 46], top: [63, 66], vel: 0.72, dt: 680, reset: true },
    { bass: [37, 44], top: [65, 68], vel: 0.74, dt: 920, reset: true },

    // Octave Echo (luminous upper register)
    { bass: [37, 49], top: [77, 80], vel: 0.80, dt: 680, reset: true },
    { top: [73, 77], vel: 0.82, dt: 820 },
    { bass: [42, 54], top: [75, 78], vel: 0.82, dt: 560, reset: true },
    { top: [73, 77], vel: 0.80, dt: 480 },
    { top: [70, 73], vel: 0.80, dt: 780 },
    { bass: [44, 56], top: [72, 75], vel: 0.82, dt: 580, reset: true },
    { top: [68, 72], vel: 0.78, dt: 520 },
    { top: [73, 77], vel: 0.84, dt: 900 },
  ];

  for (const ev of openingEvents) {
    const notes: StepNote[] = [];
    if (ev.bass) {
      notes.push(...ev.bass.map((b) => makeNote(b, 0.58, 2600, true)));
    }
    notes.push(...ev.top.map((t, idx) => makeNote(t, idx === ev.top.length - 1 ? ev.vel : ev.vel * 0.82, 1800, false)));
    out.push({
      notes,
      dtMs: ev.dt,
      pedalReset: ev.reset ?? false,
      pedalReleaseMs: 160,
    });
  }

  // Section B: Un poco mosso — Shimmering 9/8 Moonlight Arpeggio Waves (1 tap = 1 translucent note!)
  const arpeggioWaves: Array<{
    bass: number[];
    wave: number[];
    melodyAt: Record<number, number>;
  }> = [
    // Wave 1: Db Major 9
    {
      bass: [37, 49],
      wave: [56, 61, 65, 68, 73, 68, 65, 61, 68],
      melodyAt: { 0: 77, 4: 80, 7: 77 },
    },
    // Wave 2: Fm7 / Ab
    {
      bass: [41, 53],
      wave: [56, 60, 65, 68, 72, 68, 65, 60, 68],
      melodyAt: { 0: 75, 4: 77, 7: 75 },
    },
    // Wave 3: Gb Major 7
    {
      bass: [42, 54],
      wave: [58, 61, 66, 70, 73, 70, 66, 61, 70],
      melodyAt: { 0: 78, 4: 82, 7: 80 },
    },
    // Wave 4: Ebm7 -> Ab9
    {
      bass: [39, 51],
      wave: [58, 61, 66, 70, 75, 70, 66, 61, 68],
      melodyAt: { 0: 77, 4: 78, 7: 75 },
    },
    // Wave 5: Db Major Climax Swell
    {
      bass: [37, 49],
      wave: [56, 61, 65, 68, 73, 77, 73, 68, 65],
      melodyAt: { 0: 80, 4: 85, 7: 80 },
    },
    // Wave 6: Gb Major 9 -> F7sus
    {
      bass: [42, 54],
      wave: [58, 61, 66, 70, 73, 70, 66, 61, 58],
      melodyAt: { 0: 78, 4: 77, 7: 75 },
    },
    // Wave 7: Ab7 -> Db Resolution preparation
    {
      bass: [44, 56],
      wave: [60, 63, 66, 72, 75, 72, 66, 63, 60],
      melodyAt: { 0: 75, 4: 77, 7: 72 },
    },
  ];

  for (const wv of arpeggioWaves) {
    wv.wave.forEach((m, i) => {
      const notes: StepNote[] = [];
      if (i === 0) {
        notes.push(...wv.bass.map((b) => makeNote(b, 0.60, 2900, true)));
      }
      notes.push(makeNote(m, 0.46 + (i % 3) * 0.05, 1100, false));
      const mel = wv.melodyAt[i];
      if (mel !== undefined) {
        notes.push(makeNote(mel, 0.84, 1500, false));
      }
      out.push({
        notes,
        dtMs: 280,
        pedalReset: i === 0,
        pedalReleaseMs: 160,
      });
    });
  }

  // Final Whisper-Quiet Rising Db Major 9 Moonlight Arpeggio
  const finalMist = [37, 44, 49, 56, 61, 65, 68, 73, 77];
  finalMist.forEach((m, i) => {
    out.push({
      notes: [makeNote(m, i < 2 ? 0.56 : 0.62 + i * 0.02, 4200, true)],
      dtMs: i === finalMist.length - 1 ? 1400 : 250,
      pedalReset: i === 0,
      pedalReleaseMs: 180,
    });
  });

  return compileDirectScore(out);
}

/**
 * 6. W.A. 모차르트 — 작은별 변주곡 (Ah vous dirai-je, Maman, K. 265, C Major)
 * Pure 1-tap = 1-note/chord direct score:
 * Theme -> Var. I (Sparkling runs) -> Var. VIII (Poetic C minor) -> Bright C Major Finale (~128 steps)
 */
function createMozartTwinkleVariations(): BalladStepsPayload {
  const out: DirectTapEvent[] = [];

  const pushTap = (
    notes: StepNote[],
    dtMs: number,
    pedalReset = false,
    pedalReleaseMs = 95,
  ) => {
    out.push({ notes, dtMs, pedalReset, pedalReleaseMs });
  };

  // --- THEME: Authentic Mozart K. 265 Theme (C Major, clear contrapuntal left hand) ---
  // A: C-C-G-G-A-A-G | F-F-E-E-D-D-C
  // B: G-G-F-F-E-E-D | G-G-F-F-E-E-D
  // A': C-C-G-G-A-A-G | F-F-E-E-D-D-C
  const themeA: Array<[number, number[], number, boolean?]> = [
    [72, [48, 60], 390, true], // C5
    [72, [64], 390], // C5
    [79, [52, 64], 390, true], // G5
    [79, [60], 390], // G5
    [81, [53, 65], 390, true], // A5
    [81, [60], 390], // A5
    [79, [52, 60, 64], 740, true], // G5 (half)
    [77, [50, 62], 390, true], // F5
    [77, [59], 390], // F5
    [76, [48, 60], 390, true], // E5
    [76, [55], 390], // E5
    [74, [53, 57], 390, true], // D5
    [74, [55, 59], 390, true], // D5
    [72, [48, 55, 60], 760, true], // C5 (half)
  ];

  const themeB: Array<[number, number[], number, boolean?]> = [
    [79, [52, 64], 390, true], // G5
    [79, [60], 390], // G5
    [77, [50, 62], 390, true], // F5
    [77, [59], 390], // F5
    [76, [48, 60], 390, true], // E5
    [76, [55], 390], // E5
    [74, [43, 55, 59], 740, true], // D5 (half)
  ];

  const emitThemeLine = (line: Array<[number, number[], number, boolean?]>, velBase = 0.84) => {
    for (const [mel, lh, dt, reset] of line) {
      pushTap(
        [
          ...lh.map((b) => makeNote(b, 0.56, dt * 1.45, b <= 52)),
          makeNote(mel, velBase, dt * 1.35, false),
        ],
        dt,
        reset ?? false,
      );
    }
  };

  emitThemeLine(themeA, 0.84);
  emitThemeLine(themeB, 0.84);
  emitThemeLine(themeB, 0.82);
  emitThemeLine(themeA, 0.86);

  // --- VARIATION I: Sparkling Mozart Right-Hand Running Notes (fun fine-motor agility!) ---
  const var1Bars: Array<{ bass: number[]; run: number[]; reset?: boolean }> = [
    { bass: [48, 60], run: [72, 71, 72, 74, 76, 74, 76, 79], reset: true }, // C -> G
    { bass: [53, 60], run: [81, 83, 81, 79, 81, 79, 77, 76], reset: true }, // A -> G
    { bass: [50, 59], run: [77, 76, 77, 79, 76, 74, 76, 72], reset: true }, // F -> E
    { bass: [55, 59], run: [74, 76, 74, 72, 71, 74, 72], reset: true }, // D -> C
    { bass: [52, 60], run: [79, 77, 76, 77, 74, 76, 72, 74], reset: true }, // G -> F -> E -> D
    { bass: [48, 60], run: [72, 74, 76, 79, 81, 79, 76, 72], reset: true }, // C sparkle
  ];

  for (const vb of var1Bars) {
    vb.run.forEach((m, i) => {
      const notes: StepNote[] = [];
      if (i === 0) {
        notes.push(...vb.bass.map((b) => makeNote(b, 0.62, 1300, true)));
      } else if (i === 4) {
        notes.push(makeNote(vb.bass[1], 0.48, 700, false));
      }
      notes.push(makeNote(m, i === 0 || i === 4 ? 0.88 : 0.80, 480, false));
      pushTap(notes, i === vb.run.length - 1 ? 360 : 225, i === 0 && (vb.reset ?? true));
    });
  }

  // --- VARIATION VIII: Expressive C Minor Contrast (poetic rubato pause) ---
  const minorLine: Array<[number, number[], number, boolean?]> = [
    [72, [48, 55, 60], 480, true], // C5 (Cm)
    [72, [63], 480], // C5 + Eb4
    [79, [51, 63], 480, true], // G5
    [79, [60], 480], // G5
    [80, [44, 56, 63], 520, true], // Ab5! (Ab Major warmth)
    [80, [60], 480], // Ab5
    [79, [43, 55, 62], 820, true], // G5 (G)
    [77, [41, 53, 60], 480, true], // F5 (Fm)
    [77, [56], 480],
    [75, [48, 55, 60], 480, true], // Eb5 (Cm)
    [75, [55], 480],
    [74, [43, 53, 59], 520, true], // D5 (G7)
    [74, [55, 59], 520],
    [72, [48, 55, 60], 860, true], // C5
  ];
  emitThemeLine(minorLine, 0.82);

  // --- FINALE: Radiant C Major Triumph (Full Harmony & Crisp Cadence) ---
  const finaleLine: Array<[number, number[], number, boolean?]> = [
    [72, [48, 55, 60, 64], 360, true], // C5
    [72, [55, 64], 360],
    [79, [52, 60, 64], 360, true], // G5
    [79, [60, 64], 360],
    [81, [53, 60, 65], 360, true], // A5
    [81, [60, 65], 360],
    [79, [48, 55, 64], 680, true], // G5
    [77, [50, 57, 62], 360, true], // F5
    [77, [55, 59], 360],
    [76, [48, 55, 60], 360, true], // E5
    [76, [52, 60], 360],
    [74, [43, 55, 59, 62], 420, true], // D5 (G7)
    [74, [43, 55, 59, 65], 480, true], // D5 (G7 swell)
  ];
  emitThemeLine(finaleLine, 0.90);

  // Grand C Major Mozart Final Chord
  pushTap(
    [
      makeNote(36, 0.76, 3600, true),
      makeNote(48, 0.74, 3600, true),
      makeNote(55, 0.62, 3400, true),
      makeNote(60, 0.68, 3400, true),
      makeNote(64, 0.66, 3400, true),
      makeNote(72, 0.92, 3600, true),
      makeNote(84, 0.88, 3600, true),
    ],
    1400,
    true,
    130,
  );

  return compileDirectScore(out);
}

/**
 * 7. 생일 축하 변주곡 — Happy Birthday (Jazz & Classic Variations, F Major)
 * Pure 1-tap = 1-note/chord direct score showcasing all 3 concert-hall moods:
 * Theme (Moderato) -> Late-Night Jazz Ballad (Adagio) -> Swinging Jazz Finale (Allegro) (~108 steps)
 */
function createHappyBirthdayJazzVariations(): BalladStepsPayload {
  const out: DirectTapEvent[] = [];

  const pushTap = (
    notes: StepNote[],
    dtMs: number,
    pedalReset = false,
    pedalReleaseMs = 115,
  ) => {
    out.push({ notes, dtMs, pedalReset, pedalReleaseMs });
  };

  // --- PART 1: Warm Classic Theme (Moderato, F Major) ---
  // C5-C5-D5-C5-F5-E5 | C5-C5-D5-C5-G5-F5 | C5-C5-C6-A5-F5-E5-D5 | Bb5-Bb5-A5-F5-G5-F5
  const themeEvents: Array<[number[], number[], number, boolean?]> = [
    [[72], [60], 290, true], // C5
    [[72], [60], 260], // C5
    [[74], [41, 53, 57, 64], 420, true], // D5 (Fmaj7)
    [[72], [57, 60], 400], // C5
    [[77], [53, 57, 60], 420], // F5
    [[76], [48, 55, 58, 64], 740, true], // E5 (C7, held)

    [[72], [58], 290], // C5
    [[72], [58], 260], // C5
    [[74], [48, 55, 58, 64], 420, true], // D5 (C7)
    [[72], [55, 58], 400], // C5
    [[79], [43, 55, 58, 62], 420, true], // G5 (Gm7)
    [[77], [41, 53, 57, 60], 740, true], // F5 (F, held)

    [[72], [53, 57], 290], // C5
    [[72], [53, 57], 260], // C5
    [[84], [41, 53, 57, 64], 440, true], // C6! (Fmaj7)
    [[81], [57, 60], 400], // A5
    [[77], [46, 53, 58, 62], 420, true], // F5 (Bb)
    [[76], [53, 58], 400], // E5
    [[74], [46, 53, 58, 62], 700, true], // D5 (Bb, held)

    [[82], [58, 62], 300], // Bb5
    [[82], [58, 62], 270], // Bb5
    [[81], [41, 53, 57, 60], 420, true], // A5 (F/C)
    [[77], [53, 57], 400], // F5
    [[79], [48, 55, 58, 62], 460, true], // G5 (C9)
    [[77], [41, 53, 57, 60], 820, true], // F5 (F, held)
  ];

  for (const [mel, lh, dt, reset] of themeEvents) {
    pushTap(
      [
        ...lh.map((b) => makeNote(b, b <= 52 ? 0.64 : 0.48, dt * 1.6, b <= 52)),
        ...mel.map((m) => makeNote(m, 0.85, dt * 1.45, false)),
      ],
      dt,
      reset ?? false,
    );
  }

  // --- PART 2: Late-Night Lounge Jazz Ballad (Adagio, rich 9th/13th Bill Evans voicings) ---
  const jazzBalladEvents: Array<[number[], number[], number, boolean?]> = [
    [[72], [53, 57, 60, 64], 480, true], // C5 pickup
    [[72], [55, 58, 62], 460], // C5
    // Fmaj9 -> Em7b5 -> A7b9 -> Dm9
    [[74], [41, 52, 57, 60, 64], 560, true], // D5 (Fmaj9)
    [[72], [40, 50, 55, 58], 520, true], // C5 (Em7b5)
    [[77], [45, 55, 58, 61], 560, true], // F5 (A7b9)
    [[76], [38, 50, 53, 57, 60], 860, true], // E5 (Dm9, smoky hold)

    [[72], [53, 57, 60], 480], // C5
    [[72], [53, 57, 60], 460], // C5
    // G13 -> Gm9 -> C13b9 -> Fmaj9
    [[74], [43, 53, 59, 64], 560, true], // D5 (G13)
    [[72], [43, 53, 58, 62], 520, true], // C5 (Gm9)
    [[79], [48, 58, 61, 64], 580, true], // G5 (C13b9!)
    [[77], [41, 52, 57, 60, 64], 880, true], // F5 (Fmaj9)

    // Lush Jazz Bridge: F13 -> Bbmaj9 -> Am7 -> D7b9 -> Gm9 -> C13 -> Fmaj9
    [[72], [41, 51, 57, 62], 480, true], // C5 (F13)
    [[72], [51, 57, 62], 460], // C5
    [[84], [46, 53, 57, 60, 62], 620, true], // C6 (Bbmaj9)
    [[81], [45, 55, 60, 64], 540, true], // A5 (Am7)
    [[77], [38, 51, 54, 60], 560, true], // F5 (D7b9!)
    [[76], [43, 53, 58, 62], 540, true], // E5 (Gm9)
    [[74], [43, 53, 58, 62], 780], // D5 (Gm9 hold)

    [[82], [48, 58, 64, 69], 500, true], // Bb5 (C13)
    [[82], [58, 64, 69], 460], // Bb5
    [[81], [45, 55, 60, 64], 560, true], // A5 (Am7)
    [[77], [38, 51, 54, 60], 540, true], // F5 (D7b9)
    [[79], [43, 53, 58, 62], 560, true], // G5 (Gm9)
    [[77], [41, 52, 57, 60, 64], 860, true], // F5 (Fmaj9)
  ];

  for (const [mel, lh, dt, reset] of jazzBalladEvents) {
    pushTap(
      [
        ...lh.map((b) => makeNote(b, b <= 50 ? 0.62 : 0.46, dt * 1.9, b <= 50)),
        ...mel.map((m) => makeNote(m, 0.82, dt * 1.7, false)),
      ],
      dt,
      reset ?? false,
      145,
    );
  }

  // --- PART 3: Swinging Jazz Improv & Celebratory Finale (Allegro, sparkling upbeat runs!) ---
  const swingRuns: Array<{ lh?: number[]; mel: number[]; dt: number; vel?: number; reset?: boolean }> = [
    // Playful bluesy pickup & swing run into D5 -> F5 -> E5
    { lh: [41, 53], mel: [72], dt: 240, vel: 0.86, reset: true },
    { mel: [72], dt: 230, vel: 0.82 },
    { lh: [57, 60, 64], mel: [74], dt: 260, vel: 0.90 }, // D5
    { mel: [75], dt: 220, vel: 0.82 }, // Eb5 blue-note grace!
    { lh: [41, 53], mel: [76], dt: 250, vel: 0.88 }, // E5
    { mel: [77], dt: 260, vel: 0.90 }, // F5
    { lh: [48, 58, 64], mel: [76], dt: 320, vel: 0.90, reset: true }, // E5 (C7)
    { mel: [72], dt: 240, vel: 0.84 },
    { mel: [74], dt: 240, vel: 0.86 },
    { lh: [48, 58, 64], mel: [79], dt: 290, vel: 0.92, reset: true }, // G5
    { mel: [77], dt: 260, vel: 0.90 }, // F5
    { lh: [41, 53, 57, 64], mel: [72], dt: 250, vel: 0.86, reset: true },
    { mel: [76], dt: 230, vel: 0.84 },
    { mel: [79], dt: 240, vel: 0.88 },
    // High soaring C6 jazz climax cascade!
    { lh: [41, 53, 57, 64], mel: [84], dt: 290, vel: 0.94, reset: true }, // C6!
    { mel: [83], dt: 220, vel: 0.84 }, // B5 chromatic passing
    { lh: [45, 55, 60], mel: [81], dt: 260, vel: 0.90, reset: true }, // A5
    { mel: [79], dt: 230, vel: 0.86 }, // G5
    { lh: [46, 53, 58, 62], mel: [77], dt: 260, vel: 0.90, reset: true }, // F5
    { mel: [76], dt: 230, vel: 0.86 }, // E5
    { lh: [46, 53, 58, 62], mel: [74], dt: 300, vel: 0.90 }, // D5
    // Final Celebratory Jazz Turnaround (Bb5 -> A5 -> F5 -> G5 -> Fmaj9#11!)
    { lh: [48, 58, 64], mel: [82], dt: 250, vel: 0.92, reset: true }, // Bb5
    { mel: [82], dt: 230, vel: 0.88 },
    { lh: [45, 55, 60, 64], mel: [81], dt: 270, vel: 0.92, reset: true }, // A5
    { mel: [77], dt: 250, vel: 0.88 }, // F5
    { lh: [43, 53, 58, 62], mel: [79], dt: 290, vel: 0.92, reset: true }, // G5 (Gm9)
    { lh: [48, 58, 62, 64], mel: [76], dt: 310, vel: 0.90, reset: true }, // C9 anticipation
  ];

  for (const sr of swingRuns) {
    pushTap(
      [
        ...(sr.lh ?? []).map((b) => makeNote(b, b <= 50 ? 0.68 : 0.50, 680, b <= 50)),
        ...sr.mel.map((m) => makeNote(m, sr.vel ?? 0.88, 520, false)),
      ],
      sr.dt,
      sr.reset ?? false,
      95,
    );
  }

  // Grand Celebratory Jazz Finale Chord (Fmaj9#11 rolled glow!)
  pushTap(
    [
      makeNote(29, 0.72, 3800, true), // F1
      makeNote(41, 0.72, 3800, true), // F2
      makeNote(52, 0.58, 3600, true), // E3 (maj7)
      makeNote(57, 0.62, 3600, true), // A3
      makeNote(60, 0.60, 3600, true), // C4
      makeNote(67, 0.66, 3600, true), // G4 (9th)
      makeNote(71, 0.62, 3600, true), // B4 (#11 sparkle!)
      makeNote(77, 0.92, 3800, true), // F5
    ],
    1400,
    true,
    130,
  );

  return compileDirectScore(out);
}

/**
 * 8. Amazing Grace (어메이징 그레이스 · Reverent Classical Piano, G Major, 3/4)
 * Pure 1-tap = 1-note/chord direct score:
 * Pure Reverent Classic Hymn (Adagio) -> Serene Cathedral Arpeggio Resolution
 */
function createAmazingGraceVariations(): BalladStepsPayload {
  const out: DirectTapEvent[] = [];

  const pushTap = (
    notes: StepNote[],
    dtMs: number,
    pedalReset = false,
    pedalReleaseMs = 145,
  ) => {
    out.push({ notes, dtMs, pedalReset, pedalReleaseMs });
  };

  const emitLine = (
    line: Array<[number[], number[], number, boolean?]>,
    melVel = 0.84,
    lhVel = 0.54,
    relMs = 145,
  ) => {
    for (const [mel, lh, dt, reset] of line) {
      pushTap(
        [
          ...lh.map((b) => makeNote(b, b <= 52 ? lhVel + 0.08 : lhVel, dt * 1.8, b <= 52)),
          ...mel.map((m) => makeNote(m, melVel, dt * 1.6, false)),
        ],
        dt,
        reset ?? false,
        relMs,
      );
    }
  };

  // --- Reverent Classic Hymn (Adagio, G Major, 3/4) ---
  emitLine(
    [
      // "나 같은 죄인 살리신" (0..8)
      [[62], [50, 55], 460, true], // 0: D4 (나)
      [[67], [43, 55, 59], 740, true], // 1: G4 (같)
      [[71], [55, 59], 340], // 2: B4 (은)
      [[67], [55, 59], 340], // 3: G4
      [[71], [43, 55, 59, 62], 740, true], // 4: B4 (죄)
      [[69], [38, 50, 57, 62], 460, true], // 5: A4 (인)
      [[67], [48, 55, 60], 740, true], // 6: G4 (살)
      [[64], [48, 55, 60], 460], // 7: E4 (리)
      [[62], [43, 55, 59], 820, true], // 8: D4 (신)

      // "주 은혜 놀라워" (9..15)
      [[62], [50, 55], 440], // 9: D4 (주)
      [[67], [43, 55, 59], 740, true], // 10: G4 (은)
      [[71], [55, 59], 340], // 11: B4 (혜)
      [[67], [55, 59], 340], // 12: G4
      [[71], [40, 52, 59], 740, true], // 13: B4 (놀)
      [[69], [45, 52, 57, 60], 460, true], // 14: A4 (라)
      [[74], [38, 50, 57, 62], 920, true], // 15: D5 (워)

      // "잃었던 생명 찾았고" (16..26) — exact 3/4 bars (1200ms each), traditional C -> G plagal cadence!
      [[71], [55, 59], 440], // 16: B4 (잃)
      [[74], [43, 55, 59], 560, true], // 17: D5 (었-)
      [[71], [55, 59], 200], // 18: B4 (slur)
      [[74], [43, 55, 59], 220], // 19: D5 (던-)
      [[71], [55, 59], 220], // 20: B4 (slur -> G4)
      [[67], [43, 55, 59], 740, true], // 21: G4 (생-)
      [[62], [50, 55], 460], // 22: D4 (명)
      [[64], [48, 55, 60], 600, true], // 23: E4 (찾-) C
      [[67], [55, 60], 200], // 24: G4 (slur) C
      [[64], [48, 55, 60], 400], // 25: E4 (았-) C (traditional IV)
      [[62], [43, 55, 59], 800, true], // 26: D4 (고) G (plagal cadence)

      // "광명을 얻었네" (27..32)
      [[62], [50, 55], 440], // 27: D4 (광)
      [[67], [43, 55, 59], 740, true], // 28: G4 (명)
      [[71], [55, 59], 340], // 29: B4 (을)
      [[67], [55, 59], 340], // 30: G4
      [[71], [43, 55, 59], 740, true], // 31: B4 (얻)
      [[69], [38, 50, 57, 60], 560, true], // 32: A4 (었)
    ],
    0.82,
    0.52,
    155,
  );

  // --- Cathedral Arpeggio Resolution (Gmaj9, step 34+: 네) ---
  const cathedralArp = [31, 43, 50, 54, 57, 59, 62, 67, 79];
  cathedralArp.forEach((m, i) => {
    pushTap(
      [makeNote(m, i < 2 ? 0.66 : 0.64 + i * 0.03, 4200, true)],
      i === cathedralArp.length - 1 ? 1500 : 240,
      i === 0,
      170,
    );
  });

  return compileDirectScore(out);
}

export const MASTERPIECE_SONGS: MasterpieceSong[] = [
  {
    id: "mp_mozart_twinkle",
    title: "작은별 변주곡 (반짝반짝 작은 별, K. 265)",
    composer: "W.A. Mozart",
    subtitle: "1터치 1음 주제 → 반짝이는 변주 → 단조 → 피날레",
    payload: createMozartTwinkleVariations(),
  },
  {
    id: "mp_amazing_grace",
    title: "Amazing Grace (어메이징 그레이스)",
    composer: "Traditional · Piano",
    subtitle: "1터치 1음 경건하고 따뜻한 피아노 원곡",
    payload: createAmazingGraceVariations(),
  },
  {
    id: "mp_happy_birthday_jazz",
    title: "생일 축하 변주곡 (Happy Birthday · Jazz Variations)",
    composer: "Jazz Piano Arrangement",
    subtitle: "1터치 1음 클래식 주제 → 라운지 재즈 발라드 → 스윙 피날레",
    payload: createHappyBirthdayJazzVariations(),
  },
  {
    id: "mp_gymnopedie",
    title: "짐노페디 1번 (Gymnopédie No. 1)",
    composer: "Erik Satie",
    subtitle: "1터치 1음 느리고 몽환적인 명곡",
    payload: createGymnopedieNo1(),
  },
  {
    id: "mp_canon_d",
    title: "캐논 변주곡 (Canon in D)",
    composer: "Pachelbel",
    subtitle: "1터치 1음 단계별 변주 · 소근육 훈련 최적",
    payload: createCanonInD(),
  },
  {
    id: "mp_clair_de_lune",
    title: "달빛 (Clair de Lune)",
    composer: "Claude Debussy",
    subtitle: "1터치 1음 투명한 인상주의 아르페지오",
    payload: createClairDeLune(),
  },
];
