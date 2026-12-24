import type { BalladStepsPayload, MusicStep, StepNote } from "../audio/BalladTouchEngine";
import { MASTERPIECE_SONGS, getHappyBirthdayPartPayload } from "./masterpieceSongs";
import { KIDS_CONCERT_SONGS } from "./kidsSongs";
import { HYMN_SONGS } from "./hymnSongs";

export { KIDS_CONCERT_SONGS, HYMN_SONGS, getHappyBirthdayPartPayload };

function makeNote(
  midi: number,
  velocity: number,
  durationMs: number,
  holdUntilPedalReset = false,
): StepNote {
  return { midi, velocity, durationMs, holdUntilPedalReset };
}

/**
 * Beethoven — Piano Sonata No. 14 ("Moonlight"), Op. 27 No. 2, 1st Movement (Opening)
 * Authentic C# minor harmonic progression: bass octaves + triplet arpeggios + upper melody
 */
function createMoonlightSonata(): BalladStepsPayload {
  // Authentic Moonlight Sonata Op. 27 No. 2, 1st Mvt (Touch Pianist style: 1 tap = 1 triplet note)
  // Each segment specifies exact beat count (4 = full bar, 2 = half bar)
  const segments: Array<{
    beats: number;
    bass: number[];
    triplet: [number, number, number];
    melody?: Array<{ tripletIdx: number; midi: number; vel?: number; dur?: number }>;
  }> = [
    // Bar 1: C#m (4 beats = 12 triplet notes)
    { beats: 4, bass: [37, 49], triplet: [56, 61, 64] },
    // Bar 2: C#m / B (4 beats)
    { beats: 4, bass: [35, 47], triplet: [56, 61, 64] },
    // Bar 3: A (2 beats) -> D/F# (2 beats)
    { beats: 2, bass: [33, 45], triplet: [57, 61, 64] },
    { beats: 2, bass: [30, 42], triplet: [57, 62, 66] },
    // Bar 4: G#7 (2 beats) -> C#m (2 beats)
    { beats: 2, bass: [32, 44], triplet: [56, 60, 66] },
    { beats: 2, bass: [37, 49], triplet: [56, 61, 64] },
    // Bar 5: C#m (4 beats — iconic G#4 dotted melody enters on beat 4!)
    {
      beats: 4,
      bass: [37, 49],
      triplet: [56, 61, 64],
      melody: [
        { tripletIdx: 9, midi: 68, vel: 0.78, dur: 1200 },
        { tripletIdx: 11, midi: 68, vel: 0.74, dur: 550 },
      ],
    },
    // Bar 6: G#7 / C# (4 beats — G#4 sustained, then G#4 dotted on beat 4)
    {
      beats: 4,
      bass: [32, 44],
      triplet: [56, 60, 66],
      melody: [
        { tripletIdx: 0, midi: 68, vel: 0.84, dur: 2200 },
        { tripletIdx: 9, midi: 68, vel: 0.78, dur: 1100 },
        { tripletIdx: 11, midi: 68, vel: 0.75, dur: 550 },
      ],
    },
    // Bar 7: C#m (4 beats — A4 melody)
    {
      beats: 4,
      bass: [37, 49],
      triplet: [57, 61, 64],
      melody: [
        { tripletIdx: 0, midi: 69, vel: 0.86, dur: 2200 },
        { tripletIdx: 6, midi: 69, vel: 0.80, dur: 1600 },
      ],
    },
    // Bar 8: B7 (2 beats) -> E (2 beats) (G#4 -> F#4 -> B4)
    {
      beats: 2,
      bass: [35, 47],
      triplet: [56, 59, 64],
      melody: [{ tripletIdx: 0, midi: 68, vel: 0.82, dur: 1400 }],
    },
    {
      beats: 2,
      bass: [35, 47],
      triplet: [54, 59, 63],
      melody: [
        { tripletIdx: 0, midi: 66, vel: 0.80, dur: 1100 },
        { tripletIdx: 3, midi: 71, vel: 0.82, dur: 900 },
      ],
    },
    // Bar 9: E Major (4 beats — E4 resolution)
    {
      beats: 4,
      bass: [40, 52],
      triplet: [56, 59, 64],
      melody: [
        { tripletIdx: 0, midi: 64, vel: 0.82, dur: 2400 },
        { tripletIdx: 9, midi: 67, vel: 0.76, dur: 900 },
        { tripletIdx: 11, midi: 67, vel: 0.74, dur: 550 },
      ],
    },
    // Bar 10: Em (4 beats — G4)
    {
      beats: 4,
      bass: [40, 52],
      triplet: [55, 59, 64],
      melody: [
        { tripletIdx: 0, midi: 67, vel: 0.84, dur: 2200 },
        { tripletIdx: 9, midi: 67, vel: 0.78, dur: 1000 },
        { tripletIdx: 11, midi: 67, vel: 0.75, dur: 550 },
      ],
    },
    // Bar 11: C Major (2 beats) -> F#dim (2 beats)
    {
      beats: 2,
      bass: [36, 48],
      triplet: [55, 60, 64],
      melody: [{ tripletIdx: 0, midi: 67, vel: 0.84, dur: 1400 }],
    },
    {
      beats: 2,
      bass: [30, 42],
      triplet: [54, 60, 64],
      melody: [{ tripletIdx: 0, midi: 66, vel: 0.82, dur: 1400 }],
    },
    // Bar 12: B7 (2 beats) -> Em (2 beats)
    {
      beats: 2,
      bass: [35, 47],
      triplet: [54, 59, 63],
      melody: [{ tripletIdx: 0, midi: 66, vel: 0.80, dur: 1400 }],
    },
    {
      beats: 2,
      bass: [40, 52],
      triplet: [55, 59, 64],
      melody: [{ tripletIdx: 0, midi: 64, vel: 0.78, dur: 2200 }],
    },
  ];

  const steps: MusicStep[] = [];
  let idx = 0;
  let currentMs = 0;
  const tripletMs = 310; // Authentic Adagio sostenuto triplet pulse

  for (const seg of segments) {
    const totalTriplets = seg.beats * 3;
    for (let t = 0; t < totalTriplets; t++) {
      const anchorNotes: StepNote[] = [];
      if (t === 0) {
        for (const b of seg.bass) {
          anchorNotes.push(makeNote(b, 0.56, 3800, true));
        }
      }
      const tripMidi = seg.triplet[t % 3];
      anchorNotes.push(makeNote(tripMidi, t % 3 === 0 ? 0.44 : 0.40, 1400, true));

      const mel = seg.melody?.find((m) => m.tripletIdx === t);
      if (mel) {
        anchorNotes.push(makeNote(mel.midi, mel.vel ?? 0.82, mel.dur ?? 1600, true));
      }

      steps.push({
        stepIndex: idx++,
        timeMs: currentMs,
        anchor: { notes: anchorNotes },
        followers: [],
        pedalReset: t === 0,
        pedalReleaseMs: t === 0 ? 150 : 0,
      });
      currentMs += tripletMs;
    }
  }

  return {
    profile: "ballad_arp",
    granularity: "beat",
    steps,
  };
}

/**
 * J.S. Bach — Prelude No. 1 in C Major, BWV 846 (First 16 bars)
 * Flowing 16th-note arpeggio figures grouped into 2 steps per bar (half-bar anchors)
 */
function createBachPrelude(): BalladStepsPayload {
  // Each bar is a 5-note chord: [bass1, bass2, mid, high1, high2]
  const chords: Array<[number, number, number, number, number]> = [
    [60, 64, 67, 72, 76], // C
    [60, 62, 69, 74, 77], // Dm7/C
    [59, 62, 67, 74, 77], // G7/B
    [60, 64, 67, 72, 76], // C
    [60, 64, 69, 76, 81], // Am/C
    [60, 62, 66, 69, 74], // D7/C
    [59, 62, 67, 74, 79], // G/B
    [59, 60, 64, 67, 72], // Cmaj7/B
    [57, 60, 64, 67, 72], // Am7
    [50, 57, 62, 66, 72], // D7
    [55, 59, 62, 67, 71], // G
    [55, 58, 64, 67, 73], // C#dim7/G
    [53, 57, 62, 69, 74], // Dm/F
    [53, 56, 62, 65, 71], // Bdim7/F
    [52, 55, 60, 67, 72], // C/E
    [52, 53, 57, 60, 65], // Fmaj7/E
    [50, 53, 57, 60, 65], // Dm7
    [43, 50, 55, 59, 65], // G7
    [48, 52, 55, 60, 64], // C (Resolution)
  ];

  const steps: MusicStep[] = [];
  let idx = 0;
  let currentMs = 0;
  const halfBarMs = 1160; // 8 sixteenth notes * 145ms

  for (const [n1, n2, n3, n4, n5] of chords) {
    // Repeat each 8-note arpeggio twice per bar (authentic BWV 846)
    for (let half = 0; half < 2; half++) {
      steps.push({
        stepIndex: idx++,
        timeMs: currentMs,
        anchor: {
          notes: [makeNote(n1, 0.62, 1800, true)],
        },
        followers: [
          { offsetMs: 145, notes: [makeNote(n2, 0.56, 1500, n2 <= 55)] },
          { offsetMs: 290, notes: [makeNote(n3, 0.52, 620, false)] },
          { offsetMs: 435, notes: [makeNote(n4, 0.60, 620, false)] },
          { offsetMs: 580, notes: [makeNote(n5, 0.74, 720, false)] },
          { offsetMs: 725, notes: [makeNote(n3, 0.48, 520, false)] },
          { offsetMs: 870, notes: [makeNote(n4, 0.58, 520, false)] },
          { offsetMs: 1015, notes: [makeNote(n5, 0.70, 680, false)] },
        ],
        pedalReset: half === 0,
        pedalReleaseMs: half === 0 ? 110 : 0,
      });
      currentMs += halfBarMs;
    }
  }

  return {
    profile: "ballad_arp",
    granularity: "half_bar",
    steps,
  };
}

/**
 * Pop Piano Ballad — "Someone Like You" Style Arrangement (A Major, ~70 BPM)
 * Iconic flowing broken-chord pop piano accompaniment (A -> A/G# -> F#m -> D)
 * with soaring vocal melody, arranged in 2-beat Anchor + Followers steps.
 */
function createPopBalladSomeoneLikeYou(): BalladStepsPayload {
  type PopHalfBar = {
    bass: number[];
    arp: [number, number, number, number];
    melody?: Array<{ slot: 0 | 1 | 2 | 3; midi: number; vel?: number; dur?: number }>;
    pedalReset?: boolean;
  };

  const A_ARP: [number, number, number, number] = [57, 61, 64, 61]; // A3 C#4 E4 C#4
  const AG_ARP: [number, number, number, number] = [56, 61, 64, 61]; // G#3 C#4 E4 C#4
  const FSM_ARP: [number, number, number, number] = [54, 61, 64, 61]; // F#3 C#4 E4 C#4
  const D_ARP: [number, number, number, number] = [57, 62, 66, 62]; // A3 D4 F#4 D4
  const E_ARP: [number, number, number, number] = [56, 59, 64, 59]; // G#3 B3 E4 B3

  const halfBars: PopHalfBar[] = [
    // --- Intro (Iconic 4-bar broken-chord piano intro) ---
    { bass: [33, 45], arp: A_ARP, pedalReset: true },
    { bass: [45], arp: A_ARP, pedalReset: false },
    { bass: [32, 44], arp: AG_ARP, pedalReset: true },
    { bass: [44], arp: AG_ARP, pedalReset: false },
    { bass: [30, 42], arp: FSM_ARP, pedalReset: true },
    { bass: [42], arp: FSM_ARP, pedalReset: false },
    { bass: [38, 50], arp: D_ARP, pedalReset: true },
    { bass: [50], arp: D_ARP, pedalReset: false },

    // --- Verse (Gentle storytelling vocal melody over A - A/G# - F#m - D) ---
    {
      bass: [33, 45],
      arp: A_ARP,
      pedalReset: true,
      melody: [
        { slot: 0, midi: 73, vel: 0.80, dur: 900 }, // C#5
        { slot: 2, midi: 71, vel: 0.78, dur: 700 }, // B4
        { slot: 3, midi: 69, vel: 0.76, dur: 650 }, // A4
      ],
    },
    {
      bass: [45],
      arp: A_ARP,
      pedalReset: false,
      melody: [{ slot: 0, midi: 69, vel: 0.78, dur: 1100 }], // A4
    },
    {
      bass: [32, 44],
      arp: AG_ARP,
      pedalReset: true,
      melody: [
        { slot: 0, midi: 73, vel: 0.82, dur: 850 }, // C#5
        { slot: 2, midi: 71, vel: 0.78, dur: 650 }, // B4
        { slot: 3, midi: 68, vel: 0.76, dur: 750 }, // G#4
      ],
    },
    {
      bass: [44],
      arp: AG_ARP,
      pedalReset: false,
      melody: [{ slot: 1, midi: 69, vel: 0.76, dur: 900 }], // A4
    },
    {
      bass: [30, 42],
      arp: FSM_ARP,
      pedalReset: true,
      melody: [
        { slot: 0, midi: 73, vel: 0.84, dur: 850 }, // C#5
        { slot: 2, midi: 71, vel: 0.80, dur: 700 }, // B4
        { slot: 3, midi: 69, vel: 0.78, dur: 650 }, // A4
      ],
    },
    {
      bass: [42],
      arp: FSM_ARP,
      pedalReset: false,
      melody: [{ slot: 0, midi: 66, vel: 0.78, dur: 1100 }], // F#4
    },
    {
      bass: [38, 50],
      arp: D_ARP,
      pedalReset: true,
      melody: [
        { slot: 0, midi: 69, vel: 0.82, dur: 900 }, // A4
        { slot: 2, midi: 71, vel: 0.80, dur: 800 }, // B4
      ],
    },
    {
      bass: [50],
      arp: D_ARP,
      pedalReset: false,
      melody: [{ slot: 0, midi: 69, vel: 0.78, dur: 1200 }], // A4
    },

    // --- Pre-Chorus Lift (E -> F#m -> D) ---
    {
      bass: [40, 52],
      arp: E_ARP,
      pedalReset: true,
      melody: [
        { slot: 0, midi: 71, vel: 0.84, dur: 850 }, // B4
        { slot: 2, midi: 73, vel: 0.86, dur: 850 }, // C#5
      ],
    },
    {
      bass: [40, 52],
      arp: E_ARP,
      pedalReset: false,
      melody: [{ slot: 0, midi: 76, vel: 0.88, dur: 1200 }], // E5
    },
    {
      bass: [30, 42],
      arp: FSM_ARP,
      pedalReset: true,
      melody: [
        { slot: 0, midi: 73, vel: 0.84, dur: 850 }, // C#5
        { slot: 2, midi: 71, vel: 0.82, dur: 800 }, // B4
      ],
    },
    {
      bass: [38, 50],
      arp: D_ARP,
      pedalReset: true,
      melody: [
        { slot: 0, midi: 74, vel: 0.86, dur: 950 }, // D5
        { slot: 2, midi: 73, vel: 0.84, dur: 850 }, // C#5
      ],
    },

    // --- Chorus (Soaring A -> E -> F#m -> D x2) ---
    {
      bass: [33, 45],
      arp: A_ARP,
      pedalReset: true,
      melody: [
        { slot: 0, midi: 76, vel: 0.90, dur: 950 }, // E5
        { slot: 2, midi: 76, vel: 0.86, dur: 750 }, // E5
        { slot: 3, midi: 73, vel: 0.84, dur: 750 }, // C#5
      ],
    },
    {
      bass: [45],
      arp: A_ARP,
      pedalReset: false,
      melody: [
        { slot: 0, midi: 76, vel: 0.90, dur: 1100 }, // E5
        { slot: 2, midi: 73, vel: 0.84, dur: 850 }, // C#5
      ],
    },
    {
      bass: [40, 52],
      arp: E_ARP,
      pedalReset: true,
      melody: [
        { slot: 0, midi: 71, vel: 0.88, dur: 950 }, // B4
        { slot: 2, midi: 73, vel: 0.84, dur: 750 }, // C#5
        { slot: 3, midi: 71, vel: 0.82, dur: 700 }, // B4
      ],
    },
    {
      bass: [52],
      arp: E_ARP,
      pedalReset: false,
      melody: [{ slot: 0, midi: 68, vel: 0.82, dur: 1200 }], // G#4
    },
    {
      bass: [30, 42],
      arp: FSM_ARP,
      pedalReset: true,
      melody: [
        { slot: 0, midi: 73, vel: 0.88, dur: 900 }, // C#5
        { slot: 2, midi: 71, vel: 0.84, dur: 750 }, // B4
        { slot: 3, midi: 69, vel: 0.84, dur: 750 }, // A4
      ],
    },
    {
      bass: [42],
      arp: FSM_ARP,
      pedalReset: false,
      melody: [
        { slot: 0, midi: 69, vel: 0.84, dur: 1000 }, // A4
        { slot: 2, midi: 73, vel: 0.86, dur: 900 }, // C#5
      ],
    },
    {
      bass: [38, 50],
      arp: D_ARP,
      pedalReset: true,
      melody: [
        { slot: 0, midi: 74, vel: 0.90, dur: 950 }, // D5
        { slot: 2, midi: 73, vel: 0.86, dur: 800 }, // C#5
        { slot: 3, midi: 71, vel: 0.84, dur: 750 }, // B4
      ],
    },
    {
      bass: [50],
      arp: D_ARP,
      pedalReset: false,
      melody: [{ slot: 0, midi: 69, vel: 0.84, dur: 1300 }], // A4
    },

    // --- Chorus Peak & Warm Finale Resolution (A -> E -> F#m -> D -> A) ---
    {
      bass: [33, 45],
      arp: A_ARP,
      pedalReset: true,
      melody: [
        { slot: 0, midi: 76, vel: 0.92, dur: 1000 }, // E5
        { slot: 2, midi: 78, vel: 0.90, dur: 850 }, // F#5
        { slot: 3, midi: 76, vel: 0.88, dur: 800 }, // E5
      ],
    },
    {
      bass: [40, 52],
      arp: E_ARP,
      pedalReset: true,
      melody: [
        { slot: 0, midi: 73, vel: 0.86, dur: 950 }, // C#5
        { slot: 2, midi: 71, vel: 0.84, dur: 900 }, // B4
      ],
    },
    {
      bass: [30, 42],
      arp: FSM_ARP,
      pedalReset: true,
      melody: [
        { slot: 0, midi: 73, vel: 0.86, dur: 950 }, // C#5
        { slot: 2, midi: 69, vel: 0.82, dur: 900 }, // A4
      ],
    },
    {
      bass: [38, 50],
      arp: D_ARP,
      pedalReset: true,
      melody: [
        { slot: 0, midi: 71, vel: 0.84, dur: 950 }, // B4
        { slot: 2, midi: 69, vel: 0.80, dur: 950 }, // A4
      ],
    },
    // Gentle Outro A Major Resolution
    {
      bass: [33, 45],
      arp: A_ARP,
      pedalReset: true,
      melody: [{ slot: 0, midi: 69, vel: 0.78, dur: 1600 }],
    },
    {
      bass: [33, 45],
      arp: [57, 61, 64, 69], // Final ascending A Major chord bloom
      pedalReset: false,
      melody: [{ slot: 0, midi: 73, vel: 0.80, dur: 3600 }],
    },
  ];

  const steps: MusicStep[] = [];
  const slotMs = 215; // ~70 BPM sixteenth/eighth pop ballad pulse (4 slots = 860ms per half-bar)
  const halfBarMs = slotMs * 4;
  let currentMs = 0;

  halfBars.forEach((hb, idx) => {
    const isFinal = idx === halfBars.length - 1;
    const anchorNotes: StepNote[] = [];

    for (const b of hb.bass) {
      anchorNotes.push(makeNote(b, 0.70, isFinal ? 4200 : 2100, true));
    }
    anchorNotes.push(makeNote(hb.arp[0], 0.46, isFinal ? 3600 : 950, isFinal));

    const slot0Mel = hb.melody?.filter((m) => m.slot === 0) ?? [];
    for (const m of slot0Mel) {
      anchorNotes.push(makeNote(m.midi, m.vel ?? 0.84, m.dur ?? 1100, isFinal));
    }

    const followers = [1, 2, 3].map((slot) => {
      const notes: StepNote[] = [
        makeNote(hb.arp[slot], slot === 2 ? 0.50 : 0.44, isFinal ? 3200 : 820, isFinal),
      ];
      const slotMel = hb.melody?.filter((m) => m.slot === slot) ?? [];
      for (const m of slotMel) {
        notes.push(makeNote(m.midi, m.vel ?? 0.84, m.dur ?? 950, false));
      }
      return {
        offsetMs: slot * slotMs,
        notes,
      };
    });

    steps.push({
      stepIndex: idx,
      timeMs: currentMs,
      anchor: { notes: anchorNotes },
      followers,
      pedalReset: hb.pedalReset ?? false,
      pedalReleaseMs: hb.pedalReset ? 130 : 0,
    });
    currentMs += halfBarMs;
  });

  return {
    profile: "ballad_arp",
    granularity: "half_bar",
    steps,
  };
}

/**
 * BTS — "Butter" (Funky Piano Groove Arrangement, Ab Major, 110 BPM)
 * Crisp staccato funky bass + offbeat chord stabs + syncopated vocal melody
 * arranged in 2-beat (half-bar) Anchor + Followers groove steps.
 */
function createButterGroove(): BalladStepsPayload {
  // 110 BPM: 1 beat = 545ms, 8th = 272ms, 16th = 136ms, half-bar (2 beats) = 1090ms
  type SubHit = {
    slot: number; // 0..7 (each slot = 16th note = 136ms; 0 = beat 1, 4 = beat 2)
    bass?: number[];
    chord?: number[];
    melody?: number[];
    vel?: number;
    dur?: number;
  };

  type GrooveHalfBar = {
    hits: SubHit[];
    pedalReset?: boolean;
  };

  // Crisp funky piano voicings in Ab Major
  const Ab = [56, 60, 63]; // Ab3 C4 Eb4
  const Ab9 = [56, 60, 63, 70]; // Ab3 C4 Eb4 Bb4
  const Fm7 = [53, 56, 60, 63]; // F3 Ab3 C4 Eb4
  const DbM7 = [53, 56, 61, 65]; // F3 Ab3 Db4 F4
  const Eb = [55, 58, 63]; // G3 Bb3 Eb4
  const Eb7 = [55, 58, 61, 63]; // G3 Bb3 Db4 Eb4

  const halfBars: GrooveHalfBar[] = [
    // --- Intro: Iconic bouncy bass + crisp offbeat stabs (4 half-bars) ---
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [44], chord: Ab, dur: 210 },
        { slot: 3, bass: [56], dur: 140 },
        { slot: 4, bass: [44], chord: Ab, dur: 200 },
        { slot: 6, chord: Ab, vel: 0.56, dur: 150 },
      ],
    },
    {
      pedalReset: false,
      hits: [
        { slot: 0, bass: [44], chord: Ab, dur: 200 },
        { slot: 2, bass: [41], dur: 150 },
        { slot: 4, bass: [44], chord: Ab, dur: 210 },
        { slot: 7, bass: [43], dur: 130 },
      ],
    },
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [41], chord: Fm7, dur: 220 },
        { slot: 3, bass: [53], dur: 140 },
        { slot: 4, bass: [41], chord: Fm7, dur: 210 },
        { slot: 6, chord: Fm7, vel: 0.56, dur: 150 },
      ],
    },
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [37], chord: DbM7, dur: 220 },
        { slot: 4, bass: [39], chord: Eb, dur: 220 },
        { slot: 6, bass: [51], chord: Eb, vel: 0.58, dur: 160 },
      ],
    },

    // --- Verse: "Smooth like butter, like a criminal undercover..." ---
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [44], chord: Ab, melody: [75], vel: 0.88, dur: 260 }, // Eb5
        { slot: 2, melody: [75], vel: 0.84, dur: 180 }, // Eb5
        { slot: 4, bass: [44], chord: Ab, melody: [72], vel: 0.86, dur: 240 }, // C5
        { slot: 6, melody: [68], vel: 0.82, dur: 200 }, // Ab4
      ],
    },
    {
      pedalReset: false,
      hits: [
        { slot: 0, bass: [44], chord: Ab, melody: [70], vel: 0.86, dur: 240 }, // Bb4
        { slot: 3, melody: [72], vel: 0.84, dur: 180 }, // C5
        { slot: 4, bass: [56], chord: Ab, melody: [75], vel: 0.88, dur: 280 }, // Eb5
        { slot: 6, chord: Ab, vel: 0.54, dur: 150 },
      ],
    },
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [41], chord: Fm7, melody: [75], vel: 0.88, dur: 240 }, // Eb5
        { slot: 2, melody: [72], vel: 0.84, dur: 180 }, // C5
        { slot: 4, bass: [41], chord: Fm7, melody: [75], vel: 0.88, dur: 240 }, // Eb5
        { slot: 6, melody: [77], vel: 0.90, dur: 240 }, // F5
      ],
    },
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [37], chord: DbM7, melody: [75], vel: 0.88, dur: 260 }, // Eb5
        { slot: 2, melody: [72], vel: 0.84, dur: 200 }, // C5
        { slot: 4, bass: [39], chord: Eb, melody: [70], vel: 0.86, dur: 280 }, // Bb4
        { slot: 6, bass: [51], chord: Eb, vel: 0.56, dur: 160 },
      ],
    },
    // Verse line 2
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [44], chord: Ab, melody: [75], vel: 0.88, dur: 240 }, // Eb5
        { slot: 2, melody: [75], vel: 0.84, dur: 180 }, // Eb5
        { slot: 4, bass: [44], chord: Ab, melody: [77], vel: 0.90, dur: 240 }, // F5
        { slot: 6, melody: [75], vel: 0.86, dur: 200 }, // Eb5
      ],
    },
    {
      pedalReset: false,
      hits: [
        { slot: 0, bass: [44], chord: Ab, melody: [72], vel: 0.86, dur: 260 }, // C5
        { slot: 3, melody: [68], vel: 0.82, dur: 180 }, // Ab4
        { slot: 4, bass: [56], chord: Ab, melody: [70], vel: 0.86, dur: 260 }, // Bb4
        { slot: 6, melody: [72], vel: 0.84, dur: 200 }, // C5
      ],
    },
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [41], chord: Fm7, melody: [72], vel: 0.86, dur: 240 }, // C5
        { slot: 2, melody: [75], vel: 0.88, dur: 200 }, // Eb5
        { slot: 4, bass: [41], chord: Fm7, melody: [77], vel: 0.90, dur: 260 }, // F5
        { slot: 6, chord: Fm7, vel: 0.54, dur: 150 },
      ],
    },
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [37], chord: DbM7, melody: [75], vel: 0.88, dur: 260 }, // Eb5
        { slot: 4, bass: [39], chord: Eb7, melody: [72], vel: 0.86, dur: 240 }, // C5
        { slot: 6, melody: [70], vel: 0.84, dur: 220 }, // Bb4
      ],
    },

    // --- Pre-Chorus: "Side step, right-left, to my beat..." (punchy build-up) ---
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [37, 49], chord: DbM7, melody: [77], vel: 0.90, dur: 240 }, // F5
        { slot: 2, chord: DbM7, melody: [75], vel: 0.86, dur: 200 }, // Eb5
        { slot: 4, bass: [37], chord: DbM7, melody: [77], vel: 0.90, dur: 260 }, // F5
        { slot: 6, melody: [75], vel: 0.86, dur: 180 }, // Eb5
      ],
    },
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [39, 51], chord: Eb, melody: [75], vel: 0.90, dur: 240 }, // Eb5
        { slot: 2, chord: Eb, melody: [77], vel: 0.88, dur: 200 }, // F5
        { slot: 4, bass: [39], chord: Eb, melody: [79], vel: 0.92, dur: 300 }, // G5
        { slot: 6, chord: Eb, vel: 0.58, dur: 160 },
      ],
    },
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [41, 53], chord: Fm7, melody: [80], vel: 0.92, dur: 260 }, // Ab5
        { slot: 2, melody: [79], vel: 0.88, dur: 200 }, // G5
        { slot: 4, bass: [41], chord: Fm7, melody: [77], vel: 0.90, dur: 260 }, // F5
        { slot: 6, melody: [75], vel: 0.86, dur: 200 }, // Eb5
      ],
    },
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [39, 51], chord: Eb7, melody: [77], vel: 0.90, dur: 240 }, // F5
        { slot: 3, chord: Eb7, melody: [75], vel: 0.88, dur: 200 }, // Eb5
        { slot: 5, chord: Eb7, melody: [77], vel: 0.90, dur: 220 }, // F5
        { slot: 7, melody: [79], vel: 0.92, dur: 180 }, // G5
      ],
    },

    // --- Chorus 1: Full Funky Groove (Ab -> Fm7 -> DbM7 -> Eb) ---
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [44, 56], chord: Ab, melody: [80], vel: 0.94, dur: 280 }, // Ab5
        { slot: 2, melody: [79], vel: 0.88, dur: 190 }, // G5
        { slot: 4, bass: [44], chord: Ab, melody: [77], vel: 0.90, dur: 260 }, // F5
        { slot: 6, chord: Ab, melody: [75], vel: 0.88, dur: 220 }, // Eb5
      ],
    },
    {
      pedalReset: false,
      hits: [
        { slot: 0, bass: [44], chord: Ab, melody: [72], vel: 0.88, dur: 240 }, // C5
        { slot: 3, bass: [56], melody: [75], vel: 0.88, dur: 200 }, // Eb5
        { slot: 4, bass: [44], chord: Ab, melody: [77], vel: 0.92, dur: 280 }, // F5
        { slot: 6, chord: Ab, vel: 0.58, dur: 150 },
      ],
    },
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [41, 53], chord: Fm7, melody: [75], vel: 0.92, dur: 260 }, // Eb5
        { slot: 2, melody: [72], vel: 0.86, dur: 190 }, // C5
        { slot: 4, bass: [41], chord: Fm7, melody: [75], vel: 0.90, dur: 260 }, // Eb5
        { slot: 6, chord: Fm7, melody: [77], vel: 0.90, dur: 220 }, // F5
      ],
    },
    {
      pedalReset: false,
      hits: [
        { slot: 0, bass: [41], chord: Fm7, melody: [80], vel: 0.92, dur: 280 }, // Ab5
        { slot: 3, bass: [53], melody: [77], vel: 0.88, dur: 200 }, // F5
        { slot: 4, bass: [41], chord: Fm7, melody: [75], vel: 0.88, dur: 260 }, // Eb5
        { slot: 6, chord: Fm7, vel: 0.56, dur: 150 },
      ],
    },
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [37, 49], chord: DbM7, melody: [77], vel: 0.92, dur: 260 }, // F5
        { slot: 2, melody: [75], vel: 0.88, dur: 190 }, // Eb5
        { slot: 4, bass: [37], chord: DbM7, melody: [72], vel: 0.88, dur: 260 }, // C5
        { slot: 6, chord: DbM7, melody: [75], vel: 0.88, dur: 220 }, // Eb5
      ],
    },
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [39, 51], chord: Eb, melody: [77], vel: 0.92, dur: 260 }, // F5
        { slot: 2, melody: [75], vel: 0.88, dur: 190 }, // Eb5
        { slot: 4, bass: [39], chord: Eb7, melody: [79], vel: 0.94, dur: 300 }, // G5
        { slot: 6, bass: [51], chord: Eb7, vel: 0.60, dur: 160 },
      ],
    },

    // --- Chorus 2 (Peak Energy) + Punchy Funky Ending ---
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [44, 56], chord: Ab9, melody: [80], vel: 0.94, dur: 280 }, // Ab5
        { slot: 2, melody: [80], vel: 0.90, dur: 190 }, // Ab5
        { slot: 4, bass: [44], chord: Ab, melody: [79], vel: 0.90, dur: 260 }, // G5
        { slot: 6, chord: Ab, melody: [77], vel: 0.88, dur: 220 }, // F5
      ],
    },
    {
      pedalReset: false,
      hits: [
        { slot: 0, bass: [44], chord: Ab, melody: [75], vel: 0.90, dur: 260 }, // Eb5
        { slot: 3, bass: [56], melody: [72], vel: 0.86, dur: 200 }, // C5
        { slot: 4, bass: [44], chord: Ab, melody: [75], vel: 0.90, dur: 260 }, // Eb5
        { slot: 6, melody: [77], vel: 0.90, dur: 220 }, // F5
      ],
    },
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [41, 53], chord: Fm7, melody: [80], vel: 0.94, dur: 280 }, // Ab5
        { slot: 2, melody: [77], vel: 0.88, dur: 200 }, // F5
        { slot: 4, bass: [41], chord: Fm7, melody: [75], vel: 0.90, dur: 260 }, // Eb5
        { slot: 6, melody: [72], vel: 0.86, dur: 200 }, // C5
      ],
    },
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [37, 49], chord: DbM7, melody: [77], vel: 0.92, dur: 260 }, // F5
        { slot: 2, melody: [75], vel: 0.88, dur: 200 }, // Eb5
        { slot: 4, bass: [39, 51], chord: Eb7, melody: [77], vel: 0.92, dur: 280 }, // F5
        { slot: 6, melody: [79], vel: 0.94, dur: 240 }, // G5
      ],
    },
    // Final Funky Ab Major 9 Button Ending
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [44, 56], chord: Ab, melody: [80], vel: 0.94, dur: 260 }, // Ab5
        { slot: 3, bass: [56], chord: Ab, melody: [75], vel: 0.86, dur: 180 }, // Eb5
        { slot: 5, bass: [39], chord: Eb, melody: [79], vel: 0.90, dur: 220 }, // G5
      ],
    },
    {
      pedalReset: true,
      hits: [
        { slot: 0, bass: [32, 44], chord: Ab9, melody: [80], vel: 0.94, dur: 2800 }, // Grand Ab9 finale!
      ],
    },
  ];

  const steps: MusicStep[] = [];
  const sixteenthMs = 136; // 110 BPM (8 sixteenths = 1088ms per half-bar)
  const halfBarMs = sixteenthMs * 8;
  let currentMs = 0;

  halfBars.forEach((hb, idx) => {
    const isFinal = idx === halfBars.length - 1;
    const anchorNotes: StepNote[] = [];
    const followers: Array<{ offsetMs: number; notes: StepNote[] }> = [];

    for (const hit of hb.hits) {
      const notes: StepNote[] = [];
      const dur = hit.dur ?? 220;
      if (hit.bass) {
        for (const b of hit.bass) {
          notes.push(makeNote(b, 0.76, isFinal ? 3200 : Math.min(260, dur), isFinal));
        }
      }
      if (hit.chord) {
        for (const c of hit.chord) {
          notes.push(makeNote(c, hit.vel ? Math.min(0.60, hit.vel * 0.68) : 0.52, isFinal ? 3000 : dur, isFinal));
        }
      }
      if (hit.melody) {
        for (const m of hit.melody) {
          notes.push(makeNote(m, hit.vel ?? 0.90, isFinal ? 3400 : dur + 90, isFinal));
        }
      }
      if (notes.length === 0) continue;

      if (hit.slot === 0) {
        anchorNotes.push(...notes);
      } else {
        followers.push({
          offsetMs: hit.slot * sixteenthMs,
          notes,
        });
      }
    }

    steps.push({
      stepIndex: idx,
      timeMs: currentMs,
      anchor: { notes: anchorNotes },
      followers,
      pedalReset: hb.pedalReset ?? false,
      pedalReleaseMs: hb.pedalReset ? 95 : 0,
    });
    currentMs += halfBarMs;
  });

  return {
    profile: "ballad_pulse",
    granularity: "half_bar",
    steps,
  };
}

export interface BuiltinSong {
  id: string;
  title: string;
  composer: string;
  subtitle: string;
  payload: BalladStepsPayload;
}

export const BUILTIN_SONGS: BuiltinSong[] = [
  {
    id: "moonlight",
    title: "월광 소나타 1악장",
    composer: "Beethoven",
    subtitle: "달빛 아래 잔잔한 셋잇단음표 · 144스텝",
    payload: createMoonlightSonata(),
  },
  ...MASTERPIECE_SONGS,
  {
    id: "bach_prelude",
    title: "평균율 1번 프렐류드",
    composer: "J.S. Bach",
    subtitle: "흐르는 아르페지오 · 38스텝",
    payload: createBachPrelude(),
  },
  ...HYMN_SONGS,
  ...KIDS_CONCERT_SONGS,
];
