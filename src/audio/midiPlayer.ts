import type { GrooveStep, MidiTrack } from "../types";

interface ScheduledNote {
  trackId: string;
  pitch: number;
  start: number;
  end: number;
  velocity: number;
}

function midiToFreq(pitch: number): number {
  return 440 * Math.pow(2, (pitch - 69) / 12);
}

/**
 * Polyphonic Web Audio API MIDI synthesizer with per-stem timbre profiles
 * and a lookahead scheduler for rock-solid timing.
 */
export class WebAudioMidiPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private notes: ScheduledNote[] = [];
  private mutedTracks = new Set<string>();
  private soloTrack: string | null = null;

  private isPlaying = false;
  private startAudioTime = 0;
  private pauseOffset = 0;
  private duration = 0;
  private nextNoteIndex = 0;
  private timerId: number | null = null;
  private activeNodes = new Set<AudioNode>();
  private grooveVoiceGains = new Set<GainNode>();

  /** Trigger a single Anchor + Followers groove step immediately on user tap. */
  public triggerGrooveStep(step: GrooveStep, withPulse = true): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    // Fade out previous ringing voices cleanly in 50ms on pedalReset
    if (step.pedalReset) {
      for (const g of this.grooveVoiceGains) {
        try {
          g.gain.cancelScheduledValues(now);
          g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
        } catch {
          // Ignore already ended voices
        }
      }
      this.grooveVoiceGains.clear();
    }

    // Optional subtle muted kick/snap pulse on Anchor for pop bounce
    if (withPulse) {
      this.triggerSoftPulse(ctx, now, step.stepIndex % 2 === 1);
    }

    // 1. Anchor fires at 0ms immediately
    this.scheduleGrooveChord(ctx, now, step.anchor);

    // 2. Followers fire at their exact original offsetMs
    for (const fol of step.followers) {
      const startAt = now + (fol.offsetMs ?? 0) / 1000;
      this.scheduleGrooveChord(ctx, startAt, fol);
    }
  }

  private scheduleGrooveChord(
    ctx: AudioContext,
    startTime: number,
    ev: {
      midi: number[];
      velocity: number;
      noteVelocities?: number[];
      durationMs: number;
      noteDurationsMs?: number[];
    },
  ): void {
    if (!this.masterGain) return;
    ev.midi.forEach((pitch, idx) => {
      const velNorm = ev.noteVelocities?.[idx] ?? ev.velocity;
      const durSec = Math.max(0.08, (ev.noteDurationsMs?.[idx] ?? ev.durationMs) / 1000);
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();

      const freq = midiToFreq(pitch);
      osc.type = pitch < 55 ? "triangle" : "triangle";
      osc.frequency.setValueAtTime(freq, startTime);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(Math.min(5200, freq * 7.5), startTime);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(350, freq * 2.0),
        startTime + Math.min(durSec, 0.45),
      );

      const peak = Math.max(0.04, Math.min(0.32, velNorm * 0.28));
      const release = 0.14;
      const stopTime = startTime + durSec + release;

      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(peak, startTime + 0.006);
      env.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * 0.4), startTime + Math.min(durSec, 0.22));
      env.gain.setValueAtTime(Math.max(0.001, peak * 0.4), startTime + durSec);
      env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain!);

      this.activeNodes.add(osc);
      this.grooveVoiceGains.add(env);
      osc.onended = () => {
        this.activeNodes.delete(osc);
        this.grooveVoiceGains.delete(env);
        osc.disconnect();
        filter.disconnect();
        env.disconnect();
      };

      osc.start(startTime);
      osc.stop(stopTime + 0.02);
    });
  }

  private triggerSoftPulse(ctx: AudioContext, startTime: number, isSnap: boolean): void {
    if (!this.masterGain) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (isSnap) {
      // Subtle finger-snap click
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1600, startTime);
      osc.frequency.exponentialRampToValueAtTime(420, startTime + 0.035);
      gain.gain.setValueAtTime(0.06, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.045);
    } else {
      // Soft muted kick thump
      osc.type = "sine";
      osc.frequency.setValueAtTime(125, startTime);
      osc.frequency.exponentialRampToValueAtTime(48, startTime + 0.08);
      gain.gain.setValueAtTime(0.16, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.11);
    }
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + 0.12);
  }

  public loadTracks(tracks: MidiTrack[], duration: number): void {
    this.stop();
    this.duration = duration;
    const all: ScheduledNote[] = [];
    for (const track of tracks) {
      for (const n of track.notes) {
        all.push({
          trackId: track.id,
          pitch: n.pitch,
          start: n.start,
          end: n.end,
          velocity: n.velocity,
        });
      }
    }
    all.sort((a, b) => a.start - b.start);
    this.notes = all;
  }

  public setMutedTracks(muted: Set<string>, solo: string | null): void {
    this.mutedTracks = new Set(muted);
    this.soloTrack = solo;
  }

  public getCurrentTime(): number {
    if (!this.isPlaying || !this.ctx) {
      return this.pauseOffset;
    }
    const elapsed = this.ctx.currentTime - this.startAudioTime;
    return Math.min(Math.max(0, elapsed), this.duration);
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.35;

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 20;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.15;

      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public play(fromTime?: number): void {
    const ctx = this.ensureContext();
    if (typeof fromTime === "number") {
      this.pauseOffset = Math.min(Math.max(0, fromTime), this.duration);
    }
    if (this.pauseOffset >= this.duration && this.duration > 0) {
      this.pauseOffset = 0;
    }

    this.stopActiveNodes();
    this.isPlaying = true;
    this.startAudioTime = ctx.currentTime - this.pauseOffset;

    // Binary search or linear scan to first note >= pauseOffset
    let idx = 0;
    while (idx < this.notes.length && this.notes[idx].start < this.pauseOffset - 0.02) {
      idx++;
    }
    this.nextNoteIndex = idx;

    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
    }
    this.schedulerTick();
    this.timerId = window.setInterval(() => this.schedulerTick(), 40);
  }

  public pause(): void {
    if (!this.isPlaying) return;
    this.pauseOffset = this.getCurrentTime();
    this.isPlaying = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.stopActiveNodes();
  }

  public stop(): void {
    this.isPlaying = false;
    this.pauseOffset = 0;
    this.nextNoteIndex = 0;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.stopActiveNodes();
  }

  public seek(timeSec: number): void {
    const clamped = Math.min(Math.max(0, timeSec), this.duration);
    if (this.isPlaying) {
      this.play(clamped);
    } else {
      this.pauseOffset = clamped;
    }
  }

  private stopActiveNodes(): void {
    for (const node of this.activeNodes) {
      try {
        if ("stop" in node && typeof (node as OscillatorNode).stop === "function") {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    }
    this.activeNodes.clear();
  }

  private schedulerTick(): void {
    if (!this.isPlaying || !this.ctx || !this.masterGain) return;

    const lookahead = 0.16; // seconds
    const currentSongTime = this.ctx.currentTime - this.startAudioTime;

    if (currentSongTime >= this.duration + 0.25) {
      this.stop();
      return;
    }

    while (
      this.nextNoteIndex < this.notes.length &&
      this.notes[this.nextNoteIndex].start <= currentSongTime + lookahead
    ) {
      const note = this.notes[this.nextNoteIndex];
      this.nextNoteIndex++;

      if (this.soloTrack && note.trackId !== this.soloTrack) continue;
      if (!this.soloTrack && this.mutedTracks.has(note.trackId)) continue;

      const scheduleAt = this.startAudioTime + note.start;
      const dur = Math.max(0.05, Math.min(note.end - note.start, 4.0));
      if (scheduleAt + dur < this.ctx.currentTime) continue;

      this.triggerNote(note, Math.max(scheduleAt, this.ctx.currentTime), dur);
    }
  }

  private triggerNote(note: ScheduledNote, startTime: number, duration: number): void {
    if (!this.ctx || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    const freq = midiToFreq(note.pitch);
    const vel = Math.max(0.08, Math.min(1, note.velocity / 127));

    // Per-stem timbre shaping
    let attack = 0.01;
    let decay = 0.18;
    let sustain = 0.45;
    let release = 0.15;

    switch (note.trackId) {
      case "bass":
        osc.type = "triangle";
        filter.type = "lowpass";
        filter.frequency.value = Math.min(900, freq * 3.5);
        attack = 0.008;
        decay = 0.12;
        sustain = 0.65;
        release = 0.12;
        break;
      case "guitar":
        osc.type = "sawtooth";
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(Math.min(3500, freq * 6), startTime);
        filter.frequency.exponentialRampToValueAtTime(
          Math.max(300, freq * 1.8),
          startTime + Math.min(duration, 0.35),
        );
        attack = 0.004;
        decay = 0.2;
        sustain = 0.3;
        release = 0.14;
        break;
      case "vocals":
        osc.type = "sine";
        filter.type = "lowpass";
        filter.frequency.value = 3200;
        attack = 0.03;
        decay = 0.1;
        sustain = 0.7;
        release = 0.16;
        break;
      case "other":
        osc.type = "sawtooth";
        filter.type = "lowpass";
        filter.frequency.value = 1800;
        attack = 0.04;
        decay = 0.15;
        sustain = 0.55;
        release = 0.22;
        break;
      case "piano":
      default:
        osc.type = "triangle";
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(Math.min(4800, freq * 7), startTime);
        filter.frequency.exponentialRampToValueAtTime(
          Math.max(400, freq * 2.2),
          startTime + Math.min(duration, 0.5),
        );
        attack = 0.005;
        decay = 0.25;
        sustain = 0.35;
        release = 0.18;
        break;
    }

    osc.frequency.setValueAtTime(freq, startTime);

    const peak = vel * 0.24;
    const susLevel = Math.max(0.001, peak * sustain);
    const noteEnd = startTime + duration;
    const stopTime = noteEnd + release;

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + attack);
    env.gain.exponentialRampToValueAtTime(susLevel, startTime + Math.min(duration, attack + decay));
    env.gain.setValueAtTime(susLevel, noteEnd);
    env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    this.activeNodes.add(osc);
    osc.onended = () => {
      this.activeNodes.delete(osc);
      osc.disconnect();
      filter.disconnect();
      env.disconnect();
    };

    osc.start(startTime);
    osc.stop(stopTime + 0.02);
  }
}
