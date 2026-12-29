import {
  Mallet,
  Reverb,
  SplendidGrandPiano,
  type Smplr,
} from "smplr";

export interface StepNote {
  midi: number;
  velocity: number; // 0 ~ 1
  durationMs: number;
  holdUntilPedalReset: boolean;
}

export interface FollowerEvent {
  offsetMs: number;
  notes: StepNote[];
}

export interface MusicStep {
  stepIndex: number;
  timeMs?: number;
  anchor: { notes: StepNote[] };
  followers: FollowerEvent[];
  pedalReset: boolean;
  pedalReleaseMs: number;
}

export interface BalladStepsPayload {
  profile: "ballad_pulse" | "ballad_arp";
  granularity: "beat" | "half_bar";
  steps: MusicStep[];
}

export type InstrumentSoundMode =
  | "piano"
  | "splendid_piano"
  | "guitar"
  | "bass"
  | "harp"
  | "vibraphone"
  | "marimba"
  | "celesta"
  | "strings"
  | "cello"
  | "violin"
  | "alto_sax"
  | "tenor_sax"
  | "soprano_sax"
  | "baritone_sax";

export interface BalladEngineCallbacks {
  onAnchorPlay?: (step: MusicStep, index: number, total: number) => void;
  onFollowerPlay?: (stepIndex: number, followerIndex: number, notes: StepNote[]) => void;
  onComplete?: () => void;
}

interface ActiveVoice {
  midi: number;
  source: AudioBufferSourceNode | OscillatorNode;
  gain: GainNode;
  filter: BiquadFilterNode;
  startTime: number;
  peakGain: number;
  released: boolean;
}

const SALAMANDER_MAP: Record<number, string> = {
  21: "A0.mp3", 24: "C1.mp3", 27: "Ds1.mp3", 30: "Fs1.mp3",
  33: "A1.mp3", 36: "C2.mp3", 39: "Ds2.mp3", 42: "Fs2.mp3",
  45: "A2.mp3", 48: "C3.mp3", 51: "Ds3.mp3", 54: "Fs3.mp3",
  57: "A3.mp3", 60: "C4.mp3", 63: "Ds4.mp3", 66: "Fs4.mp3",
  69: "A4.mp3", 72: "C5.mp3", 75: "Ds5.mp3", 78: "Fs5.mp3",
  81: "A5.mp3", 84: "C6.mp3", 87: "Ds6.mp3", 90: "Fs6.mp3",
  93: "A6.mp3", 96: "C7.mp3",
};

// MusyngKite 고품질 스튜디오 SoundFont (gleitz.github.io CDN — 3반음 간격 21개 멀티샘플)
const SOUNDFONT_NOTE_MAP: Record<number, string> = {
  36: "C2.mp3", 39: "Eb2.mp3", 42: "Gb2.mp3", 45: "A2.mp3",
  48: "C3.mp3", 51: "Eb3.mp3", 54: "Gb3.mp3", 57: "A3.mp3",
  60: "C4.mp3", 63: "Eb4.mp3", 66: "Gb4.mp3", 69: "A4.mp3",
  72: "C5.mp3", 75: "Eb5.mp3", 78: "Gb5.mp3", 81: "A5.mp3",
  84: "C6.mp3", 87: "Eb6.mp3", 90: "Gb6.mp3", 93: "A6.mp3",
  96: "C7.mp3",
};

const SOUNDFONT_FOLDER_BY_MODE: Partial<Record<InstrumentSoundMode, string>> = {
  guitar: "acoustic_guitar_nylon-mp3",
  bass: "fretless_bass-mp3",
  harp: "orchestral_harp-mp3",
  vibraphone: "vibraphone-mp3",
  marimba: "marimba-mp3",
  celesta: "celesta-mp3",
  strings: "string_ensemble_1-mp3",
  cello: "cello-mp3",
  violin: "violin-mp3",
  alto_sax: "alto_sax-mp3",
  tenor_sax: "tenor_sax-mp3",
  soprano_sax: "soprano_sax-mp3",
  baritone_sax: "baritone_sax-mp3",
};

export class BalladTouchEngine {
  private ctx: AudioContext | null = null;
  private dryBus: GainNode | null = null;
  private acousticBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private samples = new Map<number, AudioBuffer>();
  private prefetchedBuffers = new Map<number, ArrayBuffer>();
  private instrumentBanks = new Map<string, Map<number, AudioBuffer>>();
  private smplrInstruments = new Map<InstrumentSoundMode, Smplr>();
  private smplrReady = new Set<InstrumentSoundMode>();
  private loadingModes = new Set<string>();
  private isPreloading = false;
  private soundMode: InstrumentSoundMode = "piano";

  private steps: MusicStep[] = [];
  private currentIndex = 0;
  private defaultPedalReleaseMs = 110;
  private loop = true;
  private callbacks: BalladEngineCallbacks;

  private activeVoices = new Set<ActiveVoice>();
  private pendingVisualTimers = new Set<number>();
  private applauseMasterGain: GainNode | null = null;
  private applauseSources: AudioBufferSourceNode[] = [];

  // 가장자리 오터치 방어 (Touch Pianist 방식: 두 손·멀티터치 자유 입력, 잠금 없음)
  private cooldownMs = 0;
  private edgeSafeZonePx = 0;
  private activePointers = new Set<number>();
  private lastAllReleasedMs = 0;
  private lastValidTouchMs = 0;
  private lastStepTriggerMs = 0;

  constructor(callbacks: BalladEngineCallbacks = {}) {
    this.callbacks = callbacks;
  }

  /** 사용자 제스처(시작/첫 터치) 또는 사전 디코딩 시 호출 */
  async init(reverbWet = 0, shouldResume = true): Promise<void> {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: "interactive" });

      // 1) 스튜디오 마스터링 체인: 3밴드 뮤지컬 EQ -> 투명 글루 리미터 -> 출력
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -3;
      this.limiter.knee.value = 12;
      this.limiter.ratio.value = 3.5;
      this.limiter.attack.value = 0.008;
      this.limiter.release.value = 0.16;
      this.limiter.connect(this.ctx.destination);
      if (typeof this.ctx.createMediaStreamDestination === "function") {
        this.recordDest = this.ctx.createMediaStreamDestination();
        this.limiter.connect(this.recordDest);
      }

      // 따뜻한 저음 바디 (+2.4dB @ 115Hz) -> 중저역 탁함 정리 (-1.6dB @ 340Hz) -> 실키한 고음 에어감 (+2.2dB @ 6.8kHz)
      const eqLow = this.ctx.createBiquadFilter();
      eqLow.type = "lowshelf";
      eqLow.frequency.value = 115;
      eqLow.gain.value = 2.4;

      const eqMid = this.ctx.createBiquadFilter();
      eqMid.type = "peaking";
      eqMid.frequency.value = 340;
      eqMid.Q.value = 0.9;
      eqMid.gain.value = -1.6;

      const eqHigh = this.ctx.createBiquadFilter();
      eqHigh.type = "highshelf";
      eqHigh.frequency.value = 6800;
      eqHigh.gain.value = 2.2;

      eqLow.connect(eqMid);
      eqMid.connect(eqHigh);
      eqHigh.connect(this.limiter);

      // 2) 투명 콘서트홀 리버브 리턴 (저음 180Hz 이하 컷 -> 화음이 뭉개지지 않는 맑은 잔향)
      const hallSendBus = this.ctx.createGain();
      hallSendBus.gain.value = 1.0;

      const hallHighpass = this.ctx.createBiquadFilter();
      hallHighpass.type = "highpass";
      hallHighpass.frequency.value = 180;
      hallHighpass.Q.value = 0.6;
      hallSendBus.connect(hallHighpass);

      // 즉시 사용 가능한 콘서트홀 임펄스 (0ms 지연), smplr 알고리즘 리버브 준비 완료 시 자동 업그레이드
      const fallbackConvolver = this.ctx.createConvolver();
      fallbackConvolver.buffer = this.createHallImpulse(this.ctx, 2.35, 2.8, true);
      const fallbackWet = this.ctx.createGain();
      fallbackWet.gain.value = 1.0;
      hallHighpass.connect(fallbackConvolver);
      fallbackConvolver.connect(fallbackWet);
      fallbackWet.connect(eqLow);

      try {
        const algoReverb = new Reverb(this.ctx);
        void algoReverb
          .ready()
          .then(() => {
            if (!this.ctx) return;
            const algoWet = this.ctx.createGain();
            algoWet.gain.value = 0.85;
            hallHighpass.connect(algoReverb.input);
            algoReverb.connect(algoWet);
            algoWet.connect(eqLow);
            // 알고리즘 리버브가 준비되면 기존 합성 임펄스를 부드럽게 크로스페이드 아웃
            const t = this.ctx.currentTime;
            fallbackWet.gain.setValueAtTime(fallbackWet.gain.value, t);
            fallbackWet.gain.linearRampToValueAtTime(0.0001, t + 0.35);
          })
          .catch(() => {
            // AudioWorklet 미지원 환경에서는 fallbackConvolver 계속 사용
          });
      } catch {
        // fallbackConvolver 유지
      }

      // 3) 피아노 버스 (드라이 원음 + 은은한 18% 콘서트홀 공간감)
      this.dryBus = this.ctx.createGain();
      this.dryBus.gain.value = 1.04;
      this.dryBus.connect(eqLow);

      const pianoHallSend = this.ctx.createGain();
      pianoHallSend.gain.value = 0.18;
      this.dryBus.connect(pianoHallSend);
      pianoHallSend.connect(hallSendBus);

      // 4) 어쿠스틱 악기 버스 (기타·베이스·하프·비브라폰·마림바·첼레스타·EP — 24% 콘서트홀 공간감)
      this.acousticBus = this.ctx.createGain();
      this.acousticBus.gain.value = 1.0;

      const acousticDry = this.ctx.createGain();
      acousticDry.gain.value = 1.28;
      this.acousticBus.connect(acousticDry);
      acousticDry.connect(eqLow);

      const acousticHallSend = this.ctx.createGain();
      acousticHallSend.gain.value = 0.24;
      this.acousticBus.connect(acousticHallSend);
      acousticHallSend.connect(hallSendBus);

      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = reverbWet;
      if (reverbWet > 0) {
        this.reverbSend.connect(hallSendBus);
      }
    }

    if (shouldResume && this.ctx.state === "suspended") {
      await this.ctx.resume();
    }
  }

  /** 연주 영상 녹화용 마스터 스테레오 오디오 스트림 반환 (피아노 + 완주 박수 포함) */
  getAudioStream(): MediaStream | null {
    return this.recordDest?.stream ?? null;
  }

  /** 페이지 로드 시 Salamander mp3 바이너리를 미리 받아 AudioBuffer 디코딩까지 완료합니다 (resume 대기 없음) */
  async prefetchSalamanderSamples(
    baseUrl = "https://tonejs.github.io/audio/salamander/",
    onProgress?: (loaded: number, total: number) => void,
  ): Promise<void> {
    if (this.isPreloading) return;
    this.isPreloading = true;
    try {
      await this.init(0, false);
    } catch {
      // AudioContext 생성 실패 시에도 바이너리 prefetch는 계속 진행
    }
    const entries = Object.entries(SALAMANDER_MAP);
    let loaded = 0;

    await Promise.allSettled(
      entries.map(async ([midiStr, file]) => {
        const midi = Number(midiStr);
        if (this.samples.has(midi)) {
          loaded += 1;
          onProgress?.(loaded, entries.length);
          return;
        }
        let buf = this.prefetchedBuffers.get(midi);
        if (!buf) {
          const res = await fetch(`${baseUrl}${file}`);
          if (!res.ok) return;
          buf = await res.arrayBuffer();
          this.prefetchedBuffers.set(midi, buf);
        }
        if (this.ctx && !this.samples.has(midi)) {
          try {
            const decoded = await this.ctx.decodeAudioData(buf.slice(0));
            this.samples.set(midi, decoded);
          } catch {
            // 첫 터치 시 loadSalamanderSamples가 재시도하도록 무시
          }
        }
        loaded += 1;
        onProgress?.(loaded, entries.length);
      }),
    );
    this.isPreloading = false;
  }

  /** Salamander Grand Piano 샘플 비동기 로드 (사전 다운로드된 버퍼 우선 디코딩) */
  async loadSalamanderSamples(
    baseUrl = "https://tonejs.github.io/audio/salamander/",
    onProgress?: (loaded: number, total: number) => void,
  ): Promise<number> {
    if (!this.ctx) await this.init();
    const entries = Object.entries(SALAMANDER_MAP);
    let loaded = 0;

    await Promise.allSettled(
      entries.map(async ([midiStr, file]) => {
        const midi = Number(midiStr);
        if (this.samples.has(midi) || !this.ctx) {
          loaded += 1;
          onProgress?.(loaded, entries.length);
          return;
        }
        let buf = this.prefetchedBuffers.get(midi);
        if (buf) {
          buf = buf.slice(0);
        } else {
          const res = await fetch(`${baseUrl}${file}`);
          if (!res.ok) return;
          buf = await res.arrayBuffer();
        }
        const decoded = await this.ctx.decodeAudioData(buf);
        this.samples.set(midi, decoded);
        loaded += 1;
        onProgress?.(loaded, entries.length);
      }),
    );

    return this.samples.size;
  }

  /** 스튜디오 멀티샘플 악기 로드 (smplr 실제 녹음 + MusyngKite SoundFont) + 메모리 캐싱 */
  async loadInstrumentSamples(
    mode: InstrumentSoundMode,
    baseUrl = "https://gleitz.github.io/midi-js-soundfonts/MusyngKite/",
  ): Promise<number> {
    if (mode === "piano") return this.samples.size;
    if (!this.ctx) await this.init();
    if (!this.ctx) return 0;

    // 1) High-fidelity studio multi-sampled instruments via smplr
    if (mode === "splendid_piano" || mode === "vibraphone") {
      if (this.smplrReady.has(mode)) return 1;
      let inst = this.smplrInstruments.get(mode);
      if (!inst) {
        const dest =
          mode === "splendid_piano"
            ? (this.dryBus ?? this.ctx.destination)
            : (this.acousticBus ?? this.dryBus ?? this.ctx.destination);
        if (mode === "splendid_piano") {
          inst = SplendidGrandPiano(this.ctx, { destination: dest, volume: 112 });
        } else {
          inst = Mallet(this.ctx, {
            instrument: "Vibraphone - Soft Mallets",
            destination: dest,
            volume: 118,
          });
        }
        this.smplrInstruments.set(mode, inst);
      }
      try {
        await inst.ready;
        this.smplrReady.add(mode);
        return 1;
      } catch {
        // Fallback to MusyngKite if smplr CDN fails
        this.smplrInstruments.delete(mode);
      }
    }

    const folder = SOUNDFONT_FOLDER_BY_MODE[mode];
    if (!folder) return 0;

    const existing = this.instrumentBanks.get(mode);
    if (existing && existing.size >= 15) return existing.size;
    if (this.loadingModes.has(mode)) return existing?.size ?? 0;

    this.loadingModes.add(mode);
    const bank = existing ?? new Map<number, AudioBuffer>();
    this.instrumentBanks.set(mode, bank);

    const entries = Object.entries(SOUNDFONT_NOTE_MAP);
    await Promise.allSettled(
      entries.map(async ([midiStr, file]) => {
        const midi = Number(midiStr);
        if (bank.has(midi) || !this.ctx) return;
        const res = await fetch(`${baseUrl}${folder}/${file}`);
        if (!res.ok) return;
        const buf = await res.arrayBuffer();
        const decoded = await this.ctx.decodeAudioData(buf);
        bank.set(midi, decoded);
      }),
    );

    this.loadingModes.delete(mode);
    return bank.size;
  }

  setSoundMode(mode: InstrumentSoundMode): void {
    this.soundMode = mode;
  }

  getSoundMode(): InstrumentSoundMode {
    return this.soundMode;
  }

  loadPayload(
    payload: BalladStepsPayload,
    options?: { loop?: boolean },
  ): void {
    this.stopAll(120);
    this.steps = payload.steps ?? [];
    this.currentIndex = 0;
    this.defaultPedalReleaseMs = payload.profile === "ballad_arp" ? 130 : 90;
    this.loop = options?.loop ?? true;
    this.lastStepTriggerMs = 0;
  }

  updateGuard(config: { cooldownMs?: number; edgeSafeZonePx?: number }): void {
    if (config.cooldownMs !== undefined) this.cooldownMs = config.cooldownMs;
    if (config.edgeSafeZonePx !== undefined) this.edgeSafeZonePx = config.edgeSafeZonePx;
  }

  /** 활성 포인터 해제 (pointerup / pointercancel 시 호출) */
  handlePointerUp(pointerId: number): void {
    if (this.activePointers.delete(pointerId) && this.activePointers.size === 0) {
      this.lastAllReleasedMs = performance.now();
    }
  }

  /** 창 포커스 이탈·초기화 시 잔여 포인터 정리 (화면 잠김 방지) */
  clearActivePointers(): void {
    if (this.activePointers.size > 0) {
      this.activePointers.clear();
      this.lastAllReleasedMs = performance.now();
    }
  }

  /**
   * Touch Pianist 방식 즉시 판정:
   * 다른 손가락이 화면에 닿아 있어도 새 접촉을 즉시 1음으로 인정 (두 손 교대·동시 터치 완전 지원, 잠금 없음).
   */
  evaluatePointerDown(e: {
    clientX: number;
    clientY: number;
    pointerId?: number;
  }): { accepted: boolean; dynamicScale: number } {
    const { clientX, clientY } = e;
    const m = this.edgeSafeZonePx;
    if (
      clientX < m ||
      clientX > window.innerWidth - m ||
      clientY < m ||
      clientY > window.innerHeight - m
    ) {
      return { accepted: false, dynamicScale: 1 };
    }

    const nowMs = performance.now();
    if (this.cooldownMs > 0 && nowMs - this.lastValidTouchMs < this.cooldownMs) {
      return { accepted: false, dynamicScale: 1 };
    }
    this.lastValidTouchMs = nowMs;

    return { accepted: true, dynamicScale: 1.0 };
  }

  /** PointerEvent 오터치 방어 통과 시 다음 스텝 즉시 실행 */
  handlePointerDown(e: PointerEvent | React.PointerEvent): boolean {
    const { accepted, dynamicScale } = this.evaluatePointerDown(e);
    if (!accepted) return false;
    return this.triggerNextStep(dynamicScale);
  }

  /** 키보드 입력이나 자동 연주에서 직접 호출 가능 */
  triggerNextStep(overrideDynamicScale?: number): boolean {
    if (!this.ctx || this.steps.length === 0) return false;
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    const nowPerf = performance.now();
    const ioiMs = this.lastStepTriggerMs > 0 ? nowPerf - this.lastStepTriggerMs : 600;
    this.lastStepTriggerMs = nowPerf;

    // 터치 위치 기반 강약(포인터) 또는 템포 감응 표현력(키보드)
    const ioiScale = Math.max(0.86, Math.min(1.12, 1.15 - (ioiMs / 1600) * 0.28));
    const dynamicScale =
      typeof overrideDynamicScale === "number"
        ? Math.max(0.76, Math.min(1.2, overrideDynamicScale))
        : ioiScale;

    // 1) 직전 스텝의 아직 울리지 않은 팔로워 즉시 취소 (중첩 소음 방지)
    this.cancelPendingFollowers(now);

    if (this.currentIndex >= this.steps.length) {
      if (this.loop) {
        this.currentIndex = 0;
      } else {
        this.callbacks.onComplete?.();
        return false;
      }
    }

    const step = this.steps[this.currentIndex];
    const playedIndex = this.currentIndex;

    // 2) 하프 페달 정리: 피아노 보이스만 페이드아웃, 리버브 잔향은 그대로 유지
    // 지속음·단선 악기(색소폰·바이올린·첼로·스트링 앙상블·베이스)는 매 스텝 자연스럽게 직전 음을 정리해 뭉개짐 방지
    const saxMode = this.isSaxMode();
    const soloLeadMode = this.isSoloLeadMode();
    const bassMode = this.soundMode === "bass";
    const stepReleaseMs = saxMode
      ? 90
      : bassMode
        ? 110
        : this.soundMode === "violin"
          ? 130
          : this.soundMode === "cello"
            ? 140
            : this.soundMode === "strings"
              ? 180
              : 0;

    if (stepReleaseMs > 0) {
      this.releaseAllActiveVoices(stepReleaseMs, now);
    } else if (step.pedalReset) {
      const releaseMs = step.pedalReleaseMs > 0 ? step.pedalReleaseMs : this.defaultPedalReleaseMs;
      this.releaseAllActiveVoices(releaseMs, now);
    }

    // 3) Anchor 화음 즉시 재생 (Touch Pianist처럼 최고음 0ms, 나머지 0~24ms 미세 휴머나이즈)
    // - 색소폰·바이올린·첼로: 솔로 단선 악기이므로 최고음(멜로디) 1음만 깔끔하게 연주
    // - 프렛리스 베이스: 최저음(베이스 라인) 1음만 단선 연주
    const sortedAnchor = [...step.anchor.notes].sort((a, b) => a.midi - b.midi);
    const lastIdx = sortedAnchor.length - 1;
    if (soloLeadMode) {
      const lead = sortedAnchor[lastIdx];
      if (lead) {
        this.scheduleNote(
          { ...lead, velocity: Math.min(1, lead.velocity * dynamicScale) },
          now,
          true,
        );
      }
    } else if (bassMode) {
      const root = sortedAnchor[0];
      if (root) {
        this.scheduleNote(
          { ...root, velocity: Math.min(1, root.velocity * dynamicScale) },
          now,
          true,
        );
      }
    } else {
      sortedAnchor.forEach((note, idx) => {
        const microSpread = idx === lastIdx ? 0 : Math.random() * 0.022;
        this.scheduleNote(
          { ...note, velocity: Math.min(1, note.velocity * dynamicScale) },
          now + microSpread,
          idx === lastIdx,
        );
      });
    }
    this.callbacks.onAnchorPlay?.(step, playedIndex, this.steps.length);

    // 4) Followers는 원곡 offsetMs 그대로 AudioContext 클럭에 예약
    step.followers.forEach((follower, fIdx) => {
      const startTime = now + Math.max(0.01, follower.offsetMs / 1000);
      const sortedFol = [...follower.notes].sort((a, b) => a.midi - b.midi);
      const lastFolIdx = sortedFol.length - 1;
      if (soloLeadMode) {
        const lead = sortedFol[lastFolIdx];
        if (lead) {
          this.scheduleNote(
            { ...lead, velocity: Math.min(1, lead.velocity * dynamicScale) },
            startTime,
            true,
          );
        }
      } else if (bassMode) {
        const root = sortedFol[0];
        if (root) {
          this.scheduleNote(
            { ...root, velocity: Math.min(1, root.velocity * dynamicScale) },
            startTime,
            true,
          );
        }
      } else {
        sortedFol.forEach((note, nIdx) => {
          this.scheduleNote(
            { ...note, velocity: Math.min(1, note.velocity * dynamicScale) },
            startTime,
            nIdx === lastFolIdx,
          );
        });
      }

      if (this.callbacks.onFollowerPlay) {
        const timerId = window.setTimeout(() => {
          this.pendingVisualTimers.delete(timerId);
          this.callbacks.onFollowerPlay?.(step.stepIndex, fIdx, follower.notes);
        }, Math.max(0, follower.offsetMs));
        this.pendingVisualTimers.add(timerId);
      }
    });

    // 5) 인덱스 전진
    this.currentIndex += 1;
    if (this.currentIndex >= this.steps.length && this.loop) {
      this.currentIndex = 0;
    } else if (this.currentIndex >= this.steps.length && !this.loop) {
      this.callbacks.onComplete?.();
    }

    return true;
  }

  getCurrentStep(): MusicStep | null {
    if (this.steps.length === 0) return null;
    return this.steps[this.currentIndex % this.steps.length];
  }

  getStepAt(index: number): MusicStep | null {
    if (index < 0 || index >= this.steps.length) return null;
    return this.steps[index];
  }

  reset(): void {
    this.stopAll(150);
    this.currentIndex = 0;
  }

  stopAll(releaseMs = 150): void {
    this.lastStepTriggerMs = 0;
    const now = this.ctx?.currentTime ?? 0;
    this.cancelPendingFollowers(now);
    this.releaseAllActiveVoices(releaseMs, now);
    for (const inst of this.smplrInstruments.values()) {
      try {
        inst.stop();
      } catch {
        // noop
      }
    }
    this.stopApplause(220);
  }

  /** 완주 시 클래식 연주장 분위기의 따뜻한 박수 소리 재생 (마지막 화음 여운 뒤 자연스럽게 시작) */
  playApplause(delaySec = 1.15): void {
    if (!this.ctx || !this.limiter) return;
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    this.stopApplause(80);

    const ctx = this.ctx;
    const t0 = ctx.currentTime + Math.max(0, delaySec);
    const totalDur = 6.0;

    // 콘서트홀 목재 반사음 질감 (고역 치찰음 부드럽게 롤오프)
    const hallTone = ctx.createBiquadFilter();
    hallTone.type = "lowpass";
    hallTone.frequency.value = 3800;
    hallTone.Q.value = 0.5;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, t0);
    master.gain.linearRampToValueAtTime(0.85, t0 + 0.9);
    master.gain.setValueAtTime(0.85, t0 + 3.4);
    master.gain.exponentialRampToValueAtTime(0.0001, t0 + totalDur);

    hallTone.connect(master);
    master.connect(this.limiter);
    this.applauseMasterGain = master;

    const sources: AudioBufferSourceNode[] = [];

    // 1) 따뜻한 홀 잔향 박수층 (중저역대 객석 울림)
    const bedLen = Math.floor(ctx.sampleRate * totalDur);
    const bedBuf = ctx.createBuffer(2, bedLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = bedBuf.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bedLen; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        const pink = (b0 + b1 + b2 + white * 0.06) * 1.4;
        const sec = i / ctx.sampleRate;
        const mod = 0.86 + 0.14 * Math.sin(sec * (5.2 + ch * 1.7) + ch * 2.1);
        data[i] = pink * mod;
      }
    }

    const bedSrc = ctx.createBufferSource();
    bedSrc.buffer = bedBuf;

    const bedFilter = ctx.createBiquadFilter();
    bedFilter.type = "bandpass";
    bedFilter.frequency.value = 1280;
    bedFilter.Q.value = 0.72;

    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.0001, t0);
    bedGain.gain.linearRampToValueAtTime(0.11, t0 + 1.1);
    bedGain.gain.setValueAtTime(0.095, t0 + 3.5);
    bedGain.gain.exponentialRampToValueAtTime(0.0001, t0 + totalDur);

    bedSrc.connect(bedFilter);
    bedFilter.connect(bedGain);
    bedGain.connect(hallTone);
    bedSrc.start(t0);
    bedSrc.stop(t0 + totalDur + 0.05);
    sources.push(bedSrc);

    // 2) 개별 관객 박수(손바닥 타격) 레이어: 처음 몇 명 -> 따뜻한 확산 -> 잔잔한 마무리
    const clapBufLen = Math.floor(ctx.sampleRate * 0.055);
    const clapBuf = ctx.createBuffer(1, clapBufLen, ctx.sampleRate);
    const clapData = clapBuf.getChannelData(0);
    for (let i = 0; i < clapBufLen; i += 1) {
      const env = Math.pow(1 - i / clapBufLen, 2.6);
      clapData[i] = (Math.random() * 2 - 1) * env;
    }

    const scheduleClap = (offsetSec: number, gainPeak: number) => {
      const src = ctx.createBufferSource();
      src.buffer = clapBuf;

      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 900 + Math.random() * 1650;
      bp.Q.value = 1.4 + Math.random() * 1.3;

      const g = ctx.createGain();
      const start = t0 + offsetSec;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(gainPeak, start + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.048);

      const panner =
        typeof ctx.createStereoPanner === "function" ? ctx.createStereoPanner() : null;
      if (panner) {
        panner.pan.value = (Math.random() * 2 - 1) * 0.85;
        src.connect(bp);
        bp.connect(g);
        g.connect(panner);
        panner.connect(hallTone);
      } else {
        src.connect(bp);
        bp.connect(g);
        g.connect(hallTone);
      }

      src.start(start);
      src.stop(start + 0.055);
      sources.push(src);
    };

    // 초반 (0.0 ~ 0.75s): 첫 관객들의 조심스러운 박수 시작
    for (let i = 0; i < 10; i += 1) {
      const off = (i / 10) * 0.72 + Math.random() * 0.07;
      scheduleClap(off, 0.05 + Math.random() * 0.055);
    }
    // 본 박수 (0.65 ~ 3.7s): 객석 전체로 번지는 따뜻한 박수
    for (let i = 0; i < 68; i += 1) {
      const off = 0.65 + Math.random() * 3.05;
      scheduleClap(off, 0.055 + Math.random() * 0.075);
    }
    // 여운 (3.7 ~ 5.5s): 서서히 잦아드는 박수
    for (let i = 0; i < 18; i += 1) {
      const u = i / 18;
      const off = 3.7 + u * 1.75 + Math.random() * 0.1;
      scheduleClap(off, (1 - u * 0.75) * (0.045 + Math.random() * 0.045));
    }

    this.applauseSources = sources;
  }

  /** 재생 중인 박수 소리를 부드럽게 페이드아웃 정지 */
  stopApplause(fadeMs = 240): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const master = this.applauseMasterGain;
    const sources = this.applauseSources;
    this.applauseMasterGain = null;
    this.applauseSources = [];

    if (master) {
      try {
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
        master.gain.linearRampToValueAtTime(0.0001, now + fadeMs / 1000);
      } catch {
        // noop
      }
    }
    for (const src of sources) {
      try {
        src.stop(now + fadeMs / 1000 + 0.02);
      } catch {
        // 이미 정지됨
      }
    }
  }

  private cancelPendingFollowers(now: number): void {
    this.pendingVisualTimers.forEach((id) => window.clearTimeout(id));
    this.pendingVisualTimers.clear();

    for (const voice of Array.from(this.activeVoices)) {
      if (voice.startTime > now + 0.005) {
        voice.released = true;
        try {
          voice.gain.gain.cancelScheduledValues(now);
          voice.gain.gain.setValueAtTime(0.0001, now);
          voice.source.stop(now + 0.002);
        } catch {
          // 이미 정지된 노드 무시
        }
        this.activeVoices.delete(voice);
      }
    }
  }

  private releaseAllActiveVoices(releaseMs: number, now: number): void {
    const activeSmplr = this.smplrInstruments.get(this.soundMode);
    if (activeSmplr && this.smplrReady.has(this.soundMode)) {
      try {
        activeSmplr.stop({ time: now + Math.max(0.03, releaseMs / 1000) });
      } catch {
        // noop
      }
    }
    const releaseSec = Math.max(0.03, releaseMs / 1000);
    for (const voice of Array.from(this.activeVoices)) {
      if (voice.released || voice.startTime > now + 0.005) continue;
      voice.released = true;
      this.fadeOutVoice(voice, now, releaseSec);
      this.activeVoices.delete(voice);
    }
  }

  private fadeOutVoice(voice: ActiveVoice, now: number, releaseSec: number): void {
    const g = voice.gain.gain;
    try {
      const hasHold =
        typeof (g as AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam })
          .cancelAndHoldAtTime === "function";
      if (hasHold) {
        (g as AudioParam & { cancelAndHoldAtTime: (t: number) => AudioParam }).cancelAndHoldAtTime(
          now,
        );
      } else {
        g.cancelScheduledValues(now);
        const safeCurrent = Math.min(voice.peakGain, Math.max(0.0001, g.value));
        g.setValueAtTime(safeCurrent, now);
      }
      g.linearRampToValueAtTime(0.0001, now + releaseSec);
      voice.source.stop(now + releaseSec + 0.015);
    } catch {
      // 이미 종료된 노드 무시
    }
  }

  /** 동일 음 재타건 시 이전 보이스를 180ms로 부드럽게 정리해 위상 겹침(탁함) 방지 */
  private duplicateNoteOff(midi: number, atTime: number): void {
    const releaseSec = 0.18;
    for (const voice of this.activeVoices) {
      if (voice.released || voice.midi !== midi) continue;
      if (voice.startTime >= atTime - 0.005) continue;
      voice.released = true;
      const g = voice.gain.gain;
      try {
        const hasHold =
          typeof (g as AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam })
            .cancelAndHoldAtTime === "function";
        if (hasHold) {
          (g as AudioParam & { cancelAndHoldAtTime: (t: number) => AudioParam }).cancelAndHoldAtTime(
            atTime,
          );
        } else {
          g.cancelScheduledValues(atTime);
          g.setValueAtTime(Math.max(0.0001, voice.peakGain), atTime);
        }
        g.linearRampToValueAtTime(0.0001, atTime + releaseSec);
        voice.source.stop(atTime + releaseSec + 0.015);
      } catch {
        // 이미 종료된 노드 무시
      }
    }
  }

  private isSaxMode(mode: InstrumentSoundMode = this.soundMode): boolean {
    return (
      mode === "alto_sax" ||
      mode === "tenor_sax" ||
      mode === "soprano_sax" ||
      mode === "baritone_sax"
    );
  }

  private isSoloLeadMode(mode: InstrumentSoundMode = this.soundMode): boolean {
    return this.isSaxMode(mode) || mode === "violin" || mode === "cello";
  }

  private scheduleNote(note: StepNote, startTime: number, _isMelodyLead = false): void {
    if (!this.ctx || !this.dryBus || !this.reverbSend) return;

    const mode = this.soundMode;

    // - Bass: keep notes naturally in warm acoustic bass register (E1..G3)
    // - Cello: transpose melodies above A4 (69) down an octave into rich cello range
    const playMidi =
      mode === "bass"
        ? note.midi > 58
          ? ((note.midi - 36) % 12) + 36
          : note.midi
        : mode === "cello" && note.midi > 69
          ? note.midi - 12
          : note.midi;

    // Route studio smplr instruments when ready
    const smplrInst = this.smplrInstruments.get(mode);
    if (smplrInst && this.smplrReady.has(mode)) {
      const vel = Math.max(0.08, Math.min(1, note.velocity));
      const ringSec = note.holdUntilPedalReset
        ? 5.5
        : Math.max(0.55, Math.min(4.2, (note.durationMs / 1000) * 1.8));
      try {
        smplrInst.start({
          note: playMidi,
          velocity: Math.max(18, Math.min(127, Math.round(vel * 124))),
          time: startTime,
          duration: ringSec,
        });
        return;
      } catch {
        // Fall through to built-in sampler on unexpected error
      }
    }

    this.duplicateNoteOff(playMidi, startTime);

    const customBank = mode !== "piano" ? this.instrumentBanks.get(mode) : undefined;
    const useCustomBank = Boolean(customBank && customBank.size > 0);
    const vel = Math.max(0.06, Math.min(1, note.velocity));

    const isSax = this.isSaxMode(mode);
    const isSoloString = mode === "violin" || mode === "cello";

    const gainMul =
      mode === "bass"
        ? 1.15
        : isSax
          ? 0.98
          : isSoloString
            ? 1.04
            : mode === "strings"
              ? 1.06
              : useCustomBank
                ? 1.48
                : 1.0;
    const maxPeak =
      mode === "bass"
        ? 0.88
        : isSax
          ? 0.78
          : isSoloString
            ? 0.82
            : mode === "strings"
              ? 0.84
              : useCustomBank
                ? 1.12
                : 0.72;
    const peakGain = Math.min(maxPeak, (0.05 + Math.pow(vel, 1.35) * 0.66) * gainMul);

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value =
      mode === "bass"
        ? 1350 + Math.pow(vel, 1.4) * 1850
        : isSax
          ? 1400 + Math.pow(vel, 1.5) * 4400
          : mode === "violin"
            ? 1600 + Math.pow(vel, 1.5) * 5200
            : mode === "cello"
              ? 1300 + Math.pow(vel, 1.5) * 3800
              : !useCustomBank
                ? 350 + Math.pow(vel, 2.72) * (13500 - 350)
                : 1100 + Math.pow(vel, 1.8) * 12400;
    filter.Q.value = 0.4;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;

    // 솔로 관·현악기(색소폰·바이올린·첼로)는 과한 홀 잔향을 피하고 또렷한 dryBus 사용
    const targetBus =
      useCustomBank && !isSax && !isSoloString && this.acousticBus
        ? this.acousticBus
        : this.dryBus;
    const panner =
      typeof this.ctx.createStereoPanner === "function"
        ? this.ctx.createStereoPanner()
        : null;
    if (panner) {
      const panVal =
        mode === "bass"
          ? 0
          : Math.max(-0.48, Math.min(0.48, ((playMidi - 60) / 36) * 0.48));
      panner.pan.value = panVal;
      filter.connect(gain);
      gain.connect(panner);
      panner.connect(targetBus);
      if (!useCustomBank && this.reverbSend.gain.value > 0) panner.connect(this.reverbSend);
    } else {
      filter.connect(gain);
      gain.connect(targetBus);
      if (!useCustomBank && this.reverbSend.gain.value > 0) gain.connect(this.reverbSend);
    }

    const nearest = this.findNearestSampleFrom(
      playMidi,
      useCustomBank && customBank ? customBank : this.samples,
    );
    let source: AudioBufferSourceNode | OscillatorNode;

    if (nearest) {
      const bufSrc = this.ctx.createBufferSource();
      bufSrc.buffer = nearest.buffer;
      bufSrc.playbackRate.value = nearest.rate;
      bufSrc.connect(filter);
      source = bufSrc;
    } else {
      const osc = this.ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = 440 * Math.pow(2, (playMidi - 69) / 12);
      osc.connect(filter);
      source = osc;
    }

    const attackSec = isSax ? 0.018 : isSoloString ? 0.022 : mode === "strings" ? 0.03 : 0.004;
    const attackEnd = startTime + attackSec;
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, attackEnd);

    let stopAt: number;
    if (nearest) {
      const sampleNaturalDur = nearest.buffer.duration / nearest.rate;
      const desiredRing = isSax
        ? Math.max(0.45, Math.min(1.65, (note.durationMs / 1000) * 1.15))
        : mode === "violin"
          ? Math.max(0.55, Math.min(2.0, (note.durationMs / 1000) * 1.25))
          : mode === "cello"
            ? Math.max(0.6, Math.min(2.2, (note.durationMs / 1000) * 1.3))
            : mode === "strings"
              ? Math.max(1.1, Math.min(2.8, (note.durationMs / 1000) * 1.5))
              : mode === "bass"
                ? Math.max(0.6, Math.min(2.4, (note.durationMs / 1000) * 1.4))
                : note.holdUntilPedalReset
                  ? 8.0
                  : Math.max(2.4, Math.min(5.8, (note.durationMs / 1000) * 2.4));
      const ringSec = Math.max(0.4, Math.min(sampleNaturalDur, desiredRing));
      stopAt = startTime + ringSec;
      const tailFadeSec = isSax ? 0.22 : isSoloString ? 0.26 : mode === "strings" ? 0.32 : 0.35;
      const tailFadeStart = Math.max(attackEnd + 0.05, stopAt - tailFadeSec);
      gain.gain.setValueAtTime(peakGain, tailFadeStart);
      gain.gain.linearRampToValueAtTime(0.0001, stopAt);
    } else if (note.holdUntilPedalReset) {
      const holdEnd = startTime + 5.6;
      stopAt = startTime + 6.1;
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain * 0.25), holdEnd);
      gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
    } else {
      const durSec = Math.max(0.35, Math.min(3.5, note.durationMs / 1000));
      const releaseTail = 0.45;
      const sustainEnd = startTime + durSec;
      stopAt = sustainEnd + releaseTail;
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain * 0.48), sustainEnd);
      gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
    }

    const voice: ActiveVoice = {
      midi: note.midi,
      source,
      gain,
      filter,
      startTime,
      peakGain,
      released: false,
    };
    this.activeVoices.add(voice);

    source.onended = () => {
      this.activeVoices.delete(voice);
      try {
        source.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // noop
      }
    };

    source.start(startTime);
    source.stop(stopAt + 0.02);
  }

  private findNearestSampleFrom(
    midi: number,
    bank: Map<number, AudioBuffer>,
  ): { buffer: AudioBuffer; rate: number } | null {
    if (bank.size === 0) return null;
    let bestMidi = -1;
    let bestDiff = Infinity;
    for (const key of bank.keys()) {
      const diff = Math.abs(key - midi);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestMidi = key;
      }
    }
    const buffer = bank.get(bestMidi);
    if (!buffer) return null;
    return { buffer, rate: Math.pow(2, (midi - bestMidi) / 12) };
  }

  /** 외부 파일 없이 자연스러운 콘서트홀 IR 생성 (고역 노이즈 감쇠 포함) */
  private createHallImpulse(
    ctx: AudioContext,
    durationSec: number,
    decay: number,
    warmStrings = false,
  ): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    const smooth = warmStrings ? 0.84 : 0.65;
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      let lp2 = 0;
      for (let i = 0; i < length; i += 1) {
        const u = i / length;
        // 18ms 프리딜레이 느낌의 부드러운 홀 확산(초기 반사음 + 따뜻한 잔향)
        const fadeIn = Math.min(1, i / (ctx.sampleRate * 0.025));
        const env = Math.pow(1 - u, decay) * fadeIn;
        const white = Math.random() * 2 - 1;
        lp = lp * smooth + white * (1 - smooth);
        lp2 = lp2 * smooth + lp * (1 - smooth);
        data[i] = (warmStrings ? lp2 : lp) * env * (warmStrings ? 1.55 : 1);
      }
    }
    return buffer;
  }
}
