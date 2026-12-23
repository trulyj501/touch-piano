export interface MidiNote {
  pitch: number;
  start: number;
  end: number;
  velocity: number;
}

export interface MidiTrack {
  id: string;
  name: string;
  label: string;
  program: number;
  color: string;
  note_count: number;
  midi_url: string;
  notes: MidiNote[];
}

export interface VideoMetadata {
  title: string;
  uploader: string;
  duration: number;
  thumbnail: string;
  url: string;
}

export interface GrooveNoteEvent {
  offsetMs?: number;
  midi: number[];
  velocity: number;
  noteVelocities?: number[];
  durationMs: number;
  noteDurationsMs?: number[];
}

export interface GrooveStep {
  stepIndex: number;
  timeSec: number;
  anchor: GrooveNoteEvent;
  followers: GrooveNoteEvent[];
  pedalReset: boolean;
}

export interface GrooveData {
  title: string;
  bpm: number;
  beatsPerStep: number;
  totalSteps: number;
  steps: GrooveStep[];
}

export interface ConversionResult {
  metadata: VideoMetadata;
  duration: number;
  bpm: number;
  model: string;
  combined_midi_url: string;
  groove_json_url?: string | null;
  groove?: GrooveData | null;
  tracks: MidiTrack[];
}

export interface JobStatus {
  job_id: string;
  status:
    | "queued"
    | "downloading"
    | "separating"
    | "transcribing"
    | "merging"
    | "completed"
    | "failed";
  progress: number;
  message: string;
  result: ConversionResult | null;
  error: string | null;
}

export type SeparationModel = "htdemucs_6s" | "htdemucs" | "none";
