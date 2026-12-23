import type { BalladStepsPayload, MusicStep, StepNote } from "../audio/BalladTouchEngine";

export interface KidsConcertSong {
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

type TapEvent = {
  notes: StepNote[];
  dtMs: number;
  pedalReset?: boolean;
  pedalReleaseMs?: number;
};

function compileKidsScore(events: TapEvent[]): BalladStepsPayload {
  const steps: MusicStep[] = [];
  let currentMs = 0;
  events.forEach((ev, idx) => {
    steps.push({
      stepIndex: idx,
      timeMs: currentMs,
      anchor: { notes: ev.notes },
      followers: [],
      pedalReset: ev.pedalReset ?? false,
      pedalReleaseMs: ev.pedalReset ? (ev.pedalReleaseMs ?? 120) : 0,
    });
    currentMs += ev.dtMs;
  });
  return { profile: "ballad_arp", granularity: "beat", steps };
}

function pushLine(
  out: TapEvent[],
  line: Array<[number[], number[], number, boolean?]>,
  melVel = 0.84,
  lhVel = 0.56,
  pedalReleaseMs = 115,
): void {
  for (const [mel, lh, dt, reset] of line) {
    out.push({
      notes: [
        ...lh.map((b) => makeNote(b, b <= 52 ? lhVel + 0.08 : lhVel, dt * 1.6, b <= 52)),
        ...mel.map((m) => makeNote(m, melVel, dt * 1.45, false)),
      ],
      dtMs: dt,
      pedalReset: reset ?? false,
      pedalReleaseMs,
    });
  }
}

/**
 * 1. 비행기 변주곡 (떴다 떴다 비행기 · Concert Variations, C Major)
 * Theme (Moderato) -> Var. I Sky-High Sparkling Run (Allegro) -> Var. II Sunset Lullaby Finale (Adagio)
 */
function createAirplaneVariations(): BalladStepsPayload {
  const out: TapEvent[] = [];

  // Theme: Warm classical C Major harmonization
  // E-D-C-D-E-E-E | D-D-D | E-G-G | E-D-C-D-E-E-E | D-D-E-D-C
  pushLine(
    out,
    [
      [[76], [48, 55, 60], 390, true], // E5
      [[74], [55, 59], 360], // D5
      [[72], [48, 55, 60], 390, true], // C5
      [[74], [55, 59], 360], // D5
      [[76], [48, 55, 60], 380, true], // E5
      [[76], [55, 60], 380], // E5
      [[76], [48, 55, 60], 720, true], // E5 (hold)

      [[74], [43, 55, 59], 380, true], // D5 (G)
      [[74], [55, 59], 380],
      [[74], [43, 55, 59], 720, true], // D5 (hold)

      [[76], [48, 55, 60], 380, true], // E5 (C)
      [[79], [52, 60, 64], 380], // G5
      [[79], [48, 55, 64], 720, true], // G5 (hold)

      [[76], [48, 55, 60], 380, true], // E5
      [[74], [55, 59], 360], // D5
      [[72], [45, 52, 60], 380, true], // C5 (Am)
      [[74], [53, 57], 360], // D5 (Dm)
      [[76], [48, 55, 60], 380, true], // E5 (C/G)
      [[76], [55, 60], 380],
      [[76], [48, 55, 60], 680, true],

      [[74], [43, 53, 59], 380, true], // D5 (G7)
      [[74], [55, 59], 380],
      [[76], [55, 60], 380], // E5
      [[74], [43, 53, 59], 420, true], // D5
      [[72], [48, 55, 60, 64], 820, true], // C5
    ],
    0.85,
  );

  // Var. I: Sky-High Sparkling Run (Allegro, soaring up into the clouds!)
  pushLine(
    out,
    [
      [[76], [48, 60], 230, true],
      [[79], [64], 220],
      [[74], [55, 59], 230, true],
      [[77], [62], 220],
      [[72], [48, 60], 230, true],
      [[76], [64], 220],
      [[74], [55, 59], 230],
      [[76], [48, 55, 60], 240, true],
      [[79], [64], 230],
      [[84], [48, 60, 64], 340, true], // C6 soar!
      [[83], [43, 55, 59], 230, true], // B5
      [[81], [59], 220], // A5
      [[79], [55, 59], 240], // G5
      [[77], [53, 59], 230], // F5
      [[76], [48, 55, 60], 240, true], // E5
      [[79], [64], 230], // G5
      [[84], [48, 60, 64], 250, true], // C6
      [[88], [52, 60, 64], 360], // E6!
      [[86], [43, 55, 59], 240, true], // D6
      [[84], [48, 55, 60], 240], // C6
      [[83], [55, 59], 240], // B5
      [[86], [43, 53, 59], 280, true], // D6 (G7)
      [[84], [48, 55, 60, 64], 740, true], // C6 landing!
    ],
    0.88,
    0.54,
  );

  // Var. II: Warm Sunset Lullaby Finale (Adagio, lush Cmaj9 -> Am9 -> Dm9 -> G13 -> Cmaj9)
  pushLine(
    out,
    [
      [[76], [48, 55, 59, 62], 520, true], // E5 (Cmaj9)
      [[74], [45, 52, 59, 60], 500, true], // D5 (Am9)
      [[72], [41, 53, 57, 64], 520, true], // C5 (Fmaj7)
      [[74], [43, 53, 59, 64], 540, true], // D5 (G13)
      [[76], [48, 55, 59, 64], 600, true], // E5 (Cmaj7)
      [[74], [38, 50, 57, 60], 540, true], // D5 (Dm7)
      [[74], [43, 53, 59, 64], 640, true], // D5 (G13)
      [[72, 84], [36, 48, 55, 59, 62, 64], 1400, true], // Grand Cmaj9 Sunset Finale!
    ],
    0.82,
    0.52,
    150,
  );

  return compileKidsScore(out);
}

/**
 * 2. 학교종 변주곡 (학교종이 땡땡땡 · Mozart & Jazz Variations, C Major)
 * Theme (Moderato) -> Var. I Recess Bell Sparkle (Allegro) -> Var. II After-School Jazz Finale (Adagio)
 */
function createSchoolBellVariations(): BalladStepsPayload {
  const out: TapEvent[] = [];

  // Theme: G-G-A-A-G-G-E | G-G-E-E-D | G-G-A-A-G-G-E | G-E-D-E-C
  pushLine(
    out,
    [
      [[79], [48, 55, 60], 380, true], // G5
      [[79], [55, 64], 380],
      [[81], [41, 53, 60], 380, true], // A5 (F)
      [[81], [53, 60], 380],
      [[79], [48, 55, 60], 380, true], // G5 (C)
      [[79], [52, 60], 380],
      [[76], [48, 55, 60], 740, true], // E5 (hold)

      [[79], [48, 55, 60], 380, true], // G5
      [[79], [55, 64], 380],
      [[76], [45, 52, 60], 380, true], // E5 (Am)
      [[76], [52, 60], 380],
      [[74], [43, 55, 59], 760, true], // D5 (G, hold)

      [[79], [48, 55, 60], 380, true], // G5
      [[79], [55, 64], 380],
      [[81], [41, 53, 60], 380, true], // A5
      [[81], [53, 60], 380],
      [[79], [48, 55, 60], 380, true], // G5
      [[79], [52, 60], 380],
      [[76], [48, 55, 60], 720, true], // E5 (hold)

      [[79], [48, 55, 60], 380, true], // G5
      [[76], [52, 60], 380], // E5
      [[74], [43, 53, 59], 380, true], // D5 (G7)
      [[76], [55, 59], 400], // E5
      [[72], [48, 55, 60, 64], 820, true], // C5 (hold)
    ],
    0.85,
  );

  // Var. I: Joyful Recess Bell Runs (Allegro, sparkling Mozart-style arpeggios)
  pushLine(
    out,
    [
      [[79], [48, 60], 230, true],
      [[76], [64], 220],
      [[79], [60], 220],
      [[81], [41, 53, 60], 240, true],
      [[84], [60], 230],
      [[81], [57], 220],
      [[79], [48, 55, 60], 240, true],
      [[76], [60], 230],
      [[72], [55], 230],
      [[76], [48, 55, 60], 360, true], // E5
      [[79], [48, 60], 230, true],
      [[83], [59], 220],
      [[79], [60], 220],
      [[76], [45, 52, 60], 230, true],
      [[74], [53, 57], 230],
      [[71], [55, 59], 230],
      [[74], [43, 55, 59], 380, true], // D5
      [[79], [48, 55, 60], 230, true],
      [[81], [53, 60], 230],
      [[83], [55, 59], 230],
      [[84], [48, 55, 60, 64], 280, true],
      [[79], [52, 60], 240],
      [[76], [55, 60], 240],
      [[74], [43, 53, 59], 280, true],
      [[72], [48, 55, 60], 680, true],
    ],
    0.88,
    0.54,
  );

  // Var. II: After-School Warm Jazz Finale (Adagio, Cmaj9 -> Fmaj9 -> Em7 -> A7 -> Dm9 -> G13 -> Cmaj9)
  pushLine(
    out,
    [
      [[79], [48, 55, 59, 62], 520, true], // G5 (Cmaj9)
      [[81], [41, 52, 57, 60], 540, true], // A5 (Fmaj7)
      [[79], [40, 50, 55, 59], 520, true], // G5 (Em7)
      [[76], [45, 55, 61, 64], 560, true], // E5 (A7)
      [[74], [38, 50, 57, 60, 64], 560, true], // D5 (Dm9)
      [[76], [43, 53, 59, 64], 620, true], // E5 (G13)
      [[72, 84], [36, 48, 55, 59, 62, 64], 1400, true], // Grand Cmaj9 Finale!
    ],
    0.82,
    0.52,
    150,
  );

  return compileKidsScore(out);
}

/**
 * 3. 섬집 아기 변주곡 (Island Baby · Chopin-Nocturne Style Lullaby Variations, F Major)
 * Theme (Adagio) -> Var. I Moonlit Ocean Wave Arpeggio (Moderato) -> Var. II Whisper Lullaby Finale (Adagio)
 */
function createIslandBabyVariations(): BalladStepsPayload {
  const out: TapEvent[] = [];

  // Theme: Tender F Major lullaby ("엄마가 섬 그늘에 굴 따러 가면 / 아기가 혼자 남아 집을 보다가...")
  pushLine(
    out,
    [
      // Phrase 1: C5-F5-F5-G5-A5-G5-F5-D5-C5
      [[72], [41, 53, 57], 480, true], // C5
      [[77], [53, 57, 60], 520], // F5
      [[77], [57, 60], 460], // F5
      [[79], [46, 53, 58], 480, true], // G5 (Bb)
      [[81], [41, 53, 57, 60], 560, true], // A5 (F)
      [[79], [53, 57], 460], // G5
      [[77], [38, 50, 57], 500, true], // F5 (Dm)
      [[74], [46, 53, 58], 500, true], // D5 (Bb)
      [[72], [48, 55, 58, 64], 820, true], // C5 (C7, hold)

      // Phrase 2: C5-F5-F5-G5-A5-G5-F5-G5
      [[72], [41, 53, 57], 480, true], // C5
      [[77], [53, 57, 60], 520], // F5
      [[77], [57, 60], 460],
      [[79], [46, 53, 58], 480, true], // G5
      [[81], [41, 53, 57, 60], 560, true], // A5
      [[79], [43, 53, 58], 500, true], // G5 (Gm7)
      [[77], [53, 57], 480], // F5
      [[79], [48, 55, 58, 64], 840, true], // G5 (C7, hold)

      // Phrase 3 ("파도가 들려주는 자장 노래에..."): A5-Bb5-C6-Bb5-A5-G5-F5-D5
      [[81], [41, 53, 57, 60], 520, true], // A5
      [[82], [46, 53, 58, 62], 520, true], // Bb5 (Bb)
      [[84], [41, 53, 57, 60], 600, true], // C6 (F/A)
      [[82], [46, 53, 58], 500, true], // Bb5
      [[81], [38, 50, 57], 520, true], // A5 (Dm)
      [[79], [43, 53, 58], 500, true], // G5 (Gm7)
      [[77], [53, 57], 480], // F5
      [[74], [46, 53, 58], 780, true], // D5 (hold)

      // Phrase 4 ("팔 베고 스르르르 잠이 듭니다"): C5-F5-A5-G5-F5-E5-F5
      [[72], [41, 53, 57], 480, true], // C5
      [[77], [53, 57, 60], 500], // F5
      [[81], [46, 53, 58, 62], 540, true], // A5 (Bbmaj7)
      [[79], [48, 55, 58, 64], 520, true], // G5 (C7)
      [[77], [53, 57], 480], // F5
      [[76], [48, 55, 58], 540, true], // E5
      [[77], [41, 53, 57, 60], 860, true], // F5
    ],
    0.80,
    0.50,
    150,
  );

  // Var. I: Moonlit Ocean Wave Arpeggio (Moderato, shimmering flowing 8ths)
  pushLine(
    out,
    [
      [[77], [41, 53], 340, true],
      [[81], [57, 60], 340],
      [[84], [65], 340],
      [[82], [46, 53, 58], 360, true], // Bb5
      [[81], [53, 57], 340],
      [[79], [43, 53, 58], 360, true], // G5
      [[77], [53, 57], 340],
      [[74], [46, 53, 58], 360, true], // D5
      [[72], [48, 55, 58], 580, true], // C5
      [[77], [41, 53, 57], 340, true],
      [[81], [57, 60], 340],
      [[84], [41, 53, 57], 380, true], // C6
      [[82], [46, 53, 58], 360, true], // Bb5
      [[81], [38, 50, 57], 360, true], // A5
      [[79], [43, 53, 58], 360, true], // G5
      [[76], [48, 55, 58], 420, true], // E5
      [[77], [41, 53, 57, 60], 780, true], // F5
    ],
    0.84,
    0.52,
    140,
  );

  // Var. II: Whisper-Soft Rising Fmaj9 Lullaby Ending (Adagio)
  const finalArp = [41, 48, 53, 57, 60, 64, 69, 77];
  finalArp.forEach((m, i) => {
    out.push({
      notes: [makeNote(m, i < 2 ? 0.56 : 0.62 + i * 0.03, 3800, true)],
      dtMs: i === finalArp.length - 1 ? 1400 : 280,
      pedalReset: i === 0,
      pedalReleaseMs: 160,
    });
  });

  return compileKidsScore(out);
}

/**
 * 4. 고향의 봄 변주곡 (Spring in My Hometown · Romantic Variations, G Major)
 * Theme (Moderato) -> Var. I Spring Breeze Variation (Allegro) -> Var. II Nostalgic Gmaj9 Finale (Adagio)
 */
function createSpringInHometownVariations(): BalladStepsPayload {
  const out: TapEvent[] = [];

  // Theme: Iconic G Major ("나의 살던 고향은 꽃 피는 산골 / 복숭아꽃 살구꽃 아기 진달래...")
  pushLine(
    out,
    [
      // Bar 1-2: B4-B4-A4-G4-A4-B4-D5 | E5-D5-B4-A4
      [[71], [43, 55, 59], 400, true], // B4 (G)
      [[71], [55, 59], 380],
      [[69], [50, 57], 380], // A4
      [[67], [43, 55, 59], 400, true], // G4
      [[69], [50, 57], 380], // A4
      [[71], [43, 55, 59], 400, true], // B4
      [[74], [55, 59], 460], // D5
      [[76], [48, 55, 60], 440, true], // E5 (C)
      [[74], [43, 55, 59], 420, true], // D5 (G)
      [[71], [55, 59], 400], // B4
      [[69], [38, 50, 57, 62], 760, true], // A4 (D7, hold)

      // Bar 3-4: B4-B4-A4-G4-A4-B4-D5 | E5-D5-A4-G4
      [[71], [43, 55, 59], 400, true],
      [[71], [55, 59], 380],
      [[69], [50, 57], 380],
      [[67], [40, 52, 59], 400, true], // G4 (Em)
      [[69], [45, 52, 57], 380, true], // A4 (Am7)
      [[71], [43, 55, 59], 400, true], // B4 (G/D)
      [[74], [55, 59], 440], // D5
      [[76], [48, 55, 60], 440, true], // E5 (C)
      [[74], [43, 55, 59], 420, true], // D5 (G)
      [[69], [38, 50, 57, 60], 460, true], // A4 (D7)
      [[67], [43, 55, 59, 62], 820, true], // G4 (G, hold)

      // Bar 5-6 ("울긋불긋 꽃 대궐 차리인 동네"): D5-E5-G5-E5-D5-B4-D5 | E5-G5-E5-D5
      [[74], [43, 55, 59], 400, true], // D5
      [[76], [48, 55, 60], 400, true], // E5 (C)
      [[79], [48, 55, 60, 64], 460], // G5
      [[76], [55, 60], 400], // E5
      [[74], [43, 55, 59], 420, true], // D5 (G)
      [[71], [55, 59], 400], // B4
      [[74], [40, 52, 59], 440, true], // D5 (Em7)
      [[76], [45, 52, 57, 60], 440, true], // E5 (Am7)
      [[79], [52, 60], 440], // G5
      [[76], [52, 60], 420], // E5
      [[74], [38, 50, 57, 60], 780, true], // D5 (D7, hold)
    ],
    0.85,
  );

  // Var. I: Fluttering Spring Breeze Variation (Allegro, sparkling upper-register petals!)
  pushLine(
    out,
    [
      [[71], [43, 55], 240, true],
      [[74], [59], 230],
      [[79], [55, 59], 250], // G5
      [[78], [50, 57], 230], // F#5
      [[79], [43, 55, 59], 250, true],
      [[83], [59, 62], 260], // B5!
      [[81], [48, 55, 60], 240, true], // A5 (C)
      [[79], [55, 60], 230], // G5
      [[76], [55, 60], 240], // E5
      [[74], [43, 55, 59], 320, true], // D5
      [[76], [48, 55, 60], 240, true],
      [[79], [60, 64], 240],
      [[83], [43, 55, 59], 260, true], // B5
      [[81], [38, 50, 57], 240, true], // A5
      [[79], [43, 55, 59], 260], // G5
      [[78], [50, 57, 60], 280, true], // F#5 (D7)
      [[79], [43, 55, 59, 62], 700, true], // G5!
    ],
    0.88,
    0.54,
  );

  // Var. II: Warm Nostalgic Romantic Finale (Adagio, Gmaj9 -> Cmaj9 -> Am9 -> D13 -> Gmaj9)
  pushLine(
    out,
    [
      [[74], [43, 54, 57, 59], 520, true], // D5 (Gmaj9)
      [[76], [48, 55, 59, 62], 540, true], // E5 (Cmaj9)
      [[74], [40, 52, 59, 62], 520, true], // D5 (Em7)
      [[71], [45, 55, 59, 60], 540, true], // B4 (Am9)
      [[69], [38, 50, 57, 60, 64], 620, true], // A4 (D13)
      [[67, 79], [31, 43, 54, 57, 59, 62], 1450, true], // Grand Gmaj9 Finale!
    ],
    0.83,
    0.52,
    155,
  );

  return compileKidsScore(out);
}

/**
 * 5. Over the Rainbow 변주곡 (무지개 너머 · Dreamy Cinema & Jazz Variations, Eb Major)
 * Theme (Adagio) -> Var. I Starlight Wish Bridge (Moderato/Allegro) -> Var. II Rainbow Finale (Adagio)
 */
function createOverTheRainbowVariations(): BalladStepsPayload {
  const out: TapEvent[] = [];

  // Theme: Iconic Eb Major Octave Leap ("Somewhere over the rainbow, way up high...")
  pushLine(
    out,
    [
      [[63], [39, 51, 55], 580, true], // Eb4 (Eb)
      [[75], [51, 55, 58, 62], 660], // Eb5! (Ebmaj7 octave leap)
      [[74], [43, 53, 58, 62], 540, true], // D5 (Gm7)
      [[70], [53, 58], 440], // Bb4
      [[72], [48, 55, 58, 63], 480, true], // C5 (Cm7)
      [[74], [55, 58], 460], // D5
      [[75], [44, 51, 56, 60], 780, true], // Eb5 (Abmaj7, hold)

      // "Way up high..."
      [[63], [44, 51, 56], 540, true], // Eb4
      [[72], [51, 56, 60, 63], 620], // C5 (Abmaj7)
      [[70], [39, 51, 55, 58], 840, true], // Bb4 (Eb, hold)

      // "There's a land that I heard of once in a lullaby..."
      [[68], [44, 51, 56], 540, true], // Ab4 (Ab)
      [[80], [51, 56, 60], 620], // Ab5! (Ab octave leap)
      [[79], [39, 51, 55, 58], 520, true], // G5 (Eb/G)
      [[75], [51, 55], 440], // Eb5
      [[77], [41, 53, 56, 60], 480, true], // F5 (Fm7)
      [[79], [46, 53, 56, 62], 480, true], // G5 (Bb7)
      [[80], [44, 51, 56, 60], 540, true], // Ab5
      [[75], [39, 51, 55, 58], 840, true], // Eb5 (Eb, hold)
    ],
    0.82,
    0.50,
    155,
  );

  // Var. I: Joyful "Someday I'll wish upon a star..." Sparkling Bridge (Moderato -> Allegro!)
  pushLine(
    out,
    [
      [[70], [39, 51, 55], 280, true], // Bb4
      [[67], [55, 58], 260], // G4
      [[70], [51, 55], 260],
      [[67], [55, 58], 260],
      [[70], [41, 53, 56], 280, true], // Fm7
      [[67], [53, 56], 260],
      [[70], [46, 53, 56, 62], 320, true], // Bb7
      [[72], [48, 55, 58, 63], 280, true], // C5 (Cm7)
      [[69], [53, 57, 60], 260], // A4
      [[72], [53, 57], 260],
      [[69], [53, 57], 260],
      [[74], [46, 53, 58, 62], 320, true], // D5 (Bb)
      [[75], [44, 51, 56, 60], 300, true], // Eb5
      [[77], [41, 53, 56, 60], 300, true], // F5
      [[79], [46, 53, 58, 62], 360, true], // G5
      [[82], [46, 53, 56, 62], 660, true], // Bb5! (Bb7 climax)
    ],
    0.86,
    0.52,
    120,
  );

  // Var. II: Dreamy Rainbow Return & Grand Ebmaj9 Finale (Adagio)
  pushLine(
    out,
    [
      [[63], [39, 51, 55], 540, true], // Eb4
      [[75], [51, 55, 58, 62], 640], // Eb5
      [[74], [43, 53, 58, 62], 540, true], // D5
      [[72], [48, 55, 58, 63], 520, true], // C5
      [[70], [44, 51, 56, 60], 560, true], // Bb4 (Abmaj9)
      [[72], [41, 53, 56, 60], 540, true], // C5 (Fm7)
      [[74], [46, 53, 56, 62], 620, true], // D5 (Bb13)
      [[75, 87], [39, 51, 55, 58, 62, 65], 1500, true], // Grand Ebmaj9 Rainbow Finale!
    ],
    0.84,
    0.52,
    165,
  );

  return compileKidsScore(out);
}

/**
 * 6. 젓가락 행진곡 변주곡 (Chopsticks · Concert & Waltz Variations, C Major, 3/4)
 * Pure 1-tap = 1-chord/note direct score:
 * Part 1 Iconic Theme (Moderato) -> Part 2 Sparkling High Waltz (Allegro) -> Part 3 Playful Ragtime Finale
 */
function createChopsticksVariations(): BalladStepsPayload {
  const out: TapEvent[] = [];

  // --- PART 1: Iconic Chopsticks Theme (C Major, 3/4) ---
  // F+G (x6) -> E+G (x6) -> D+B (x6) -> C+C (x4 + B-A walk)
  pushLine(
    out,
    [
      // Bar 1-2: F4+G4 (G7)
      [[65, 67], [43, 55], 340, true],
      [[65, 67], [59], 340],
      [[65, 67], [59], 340],
      [[65, 67], [41, 53], 340, true],
      [[65, 67], [59], 340],
      [[65, 67], [59], 340],

      // Bar 3-4: E4+G4 (C)
      [[64, 67], [48, 55], 340, true],
      [[64, 67], [60], 340],
      [[64, 67], [60], 340],
      [[64, 67], [40, 52], 340, true],
      [[64, 67], [60], 340],
      [[64, 67], [60], 340],

      // Bar 5-6: D4+B4 (G7)
      [[62, 71], [43, 55], 340, true],
      [[62, 71], [59], 340],
      [[62, 71], [59], 340],
      [[62, 71], [47, 55], 340, true],
      [[62, 71], [59], 340],
      [[62, 71], [59], 340],

      // Bar 7-8: C4+C5 (C) + playful B-A pickup walk!
      [[60, 72], [48, 55], 340, true],
      [[60, 72], [60], 340],
      [[60, 72], [60], 340],
      [[60, 72], [48, 55], 340, true],
      [[62, 71], [55], 340], // D+B
      [[64, 69], [57], 340], // E+A

      // Repeat phrase 2 with crisp cadence!
      [[65, 67], [43, 55], 340, true],
      [[65, 67], [59], 340],
      [[65, 67], [59], 340],
      [[64, 67], [48, 55], 340, true],
      [[64, 67], [60], 340],
      [[64, 67], [60], 340],
      [[62, 71], [43, 55], 340, true],
      [[62, 71], [59], 340],
      [[62, 71], [59], 340],
      [[60, 72], [48, 55, 64], 680, true], // C5 resolution (hold)
    ],
    0.84,
    0.54,
    105,
  );

  // --- PART 2: Sparkling High-Octave Concert Waltz Variation (Allegro!) ---
  pushLine(
    out,
    [
      // Playful leaping melody over classic Chopsticks harmonies
      [[77, 79], [43, 55, 59], 260, true], // F5+G5
      [[81], [59], 240], // A5
      [[79], [59], 240], // G5
      [[77, 79], [41, 53, 59], 260, true],
      [[74], [59], 240], // D5
      [[77], [59], 240], // F5

      [[76, 79], [48, 55, 60], 260, true], // E5+G5
      [[84], [60], 250], // C6!
      [[79], [60], 240], // G5
      [[76, 79], [40, 52, 60], 260, true],
      [[72], [60], 240], // C5
      [[76], [60], 240], // E5

      [[74, 83], [43, 55, 59], 260, true], // D5+B5
      [[81], [59], 240], // A5
      [[79], [59], 240], // G5
      [[74, 83], [47, 55, 59], 260, true],
      [[77], [59], 240], // F5
      [[74], [59], 240], // D5

      [[72, 84], [48, 55, 60], 270, true], // C5+C6!
      [[79], [60], 240],
      [[76], [60], 240],
      [[72, 84], [48, 55, 60], 270, true],
      [[74, 83], [55, 59], 250],
      [[76, 81], [57, 60], 250],
    ],
    0.88,
    0.56,
    95,
  );

  // --- PART 3: Playful Ragtime Chromatic Climb & Grand Concert Finale ---
  pushLine(
    out,
    [
      [[77, 79], [43, 55, 59], 260, true], // F+G
      [[78, 81], [42, 54, 60], 260, true], // F#+A (ragtime lift!)
      [[79, 83], [43, 55, 59], 280, true], // G+B
      [[76, 84], [48, 55, 60], 280, true], // E+C6
      [[74, 83], [43, 53, 59], 280, true], // D+B5 (G7)
      [[77, 81], [41, 53, 60], 280, true], // F+A5 (F)
      [[74, 79], [43, 53, 59], 340, true], // D+G5 (G7)
      [[72, 76, 79, 84], [36, 48, 55, 60, 64], 1400, true], // Grand C Major Finale!
    ],
    0.92,
    0.60,
    120,
  );

  return compileKidsScore(out);
}

export const KIDS_CONCERT_SONGS: KidsConcertSong[] = [
  {
    id: "kids_chopsticks",
    title: "젓가락 행진곡 변주곡 (Chopsticks)",
    composer: "초보자 연습용",
    subtitle: "신나는 원곡 → 경쾌한 옥타브 왈츠 → 래그타임 피날레",
    payload: createChopsticksVariations(),
  },
  {
    id: "kids_airplane",
    title: "비행기 변주곡 (떴다 떴다 비행기)",
    composer: "초보자 연습용",
    subtitle: "주제 → 하늘 아르페지오 → 노을 자장가 피날레",
    payload: createAirplaneVariations(),
  },
  {
    id: "kids_school_bell",
    title: "학교종 변주곡 (학교종이 땡땡땡)",
    composer: "초보자 연습용",
    subtitle: "주제 → 경쾌한 쉬는 시간 변주 → 재즈 피날레",
    payload: createSchoolBellVariations(),
  },
];
