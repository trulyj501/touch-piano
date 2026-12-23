import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Loader2,
  Music,
  Pause,
  Play,
  Sliders,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Youtube,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { WebAudioMidiPlayer } from "../audio/midiPlayer";
import { BalladTouchStudio } from "./BalladTouchStudio";
import { PianoRoll } from "./PianoRoll";
import type { JobStatus, SeparationModel } from "../types";

const STEM_OPTIONS = [
  { id: "piano", label: "피아노", color: "#60a5fa" },
  { id: "guitar", label: "기타", color: "#fb923c" },
  { id: "bass", label: "베이스", color: "#a78bfa" },
  { id: "vocals", label: "보컬", color: "#f472b6" },
  { id: "other", label: "기타 악기", color: "#34d399" },
];

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

interface YoutubeMidiStudioProps {
  onBackToPiano: (jobIdToPlay?: string) => void;
  onJobCompleted?: () => void;
}

export const YoutubeMidiStudio: React.FC<YoutubeMidiStudioProps> = ({
  onBackToPiano,
  onJobCompleted,
}) => {
  const [url, setUrl] = useState("");
  const [model, setModel] = useState<SeparationModel>("htdemucs_6s");
  const [smartClean, setSmartClean] = useState(true);
  const [selectedStems, setSelectedStems] = useState<string[]>([
    "piano",
    "guitar",
    "bass",
    "vocals",
    "other",
  ]);
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<JobStatus | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const playerRef = useRef<WebAudioMidiPlayer | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [pixelsPerSecond, setPixelsPerSecond] = useState(72);
  const [mutedTracks, setMutedTracks] = useState<Set<string>>(new Set());
  const [soloTrack, setSoloTrack] = useState<string | null>(null);

  if (!playerRef.current) {
    playerRef.current = new WebAudioMidiPlayer();
  }

  useEffect(() => {
    if (!jobId) return;
    let cancelled = false;

    const poll = async () => {
      try {
        const res = await fetch(`/api/jobs/${jobId}`);
        if (!res.ok) return;
        const data: JobStatus = await res.json();
        if (cancelled) return;
        setJob(data);
        if (data.status === "completed" || data.status === "failed") {
          window.clearInterval(intervalId);
          if (data.status === "completed") {
            onJobCompleted?.();
          }
        }
      } catch {
        // Keep polling
      }
    };

    void poll();
    const intervalId = window.setInterval(poll, 1200);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [jobId]);

  useEffect(() => {
    if (job?.status === "completed" && job.result && playerRef.current) {
      playerRef.current.loadTracks(job.result.tracks, job.result.duration);
      setMutedTracks(new Set());
      setSoloTrack(null);
      setCurrentTime(0);
      setIsPlaying(false);
    }
  }, [job?.status, job?.job_id]);

  useEffect(() => {
    playerRef.current?.setMutedTracks(mutedTracks, soloTrack);
  }, [mutedTracks, soloTrack]);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    const tick = () => {
      const player = playerRef.current;
      if (!player) return;
      setCurrentTime(player.getCurrentTime());
      if (!player.getIsPlaying()) {
        setIsPlaying(false);
        setCurrentTime(0);
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  useEffect(() => {
    return () => {
      playerRef.current?.stop();
    };
  }, []);

  const toggleStemSelection = (stemId: string) => {
    setSelectedStems((prev) => {
      if (prev.includes(stemId)) {
        if (prev.length === 1) return prev;
        return prev.filter((s) => s !== stemId);
      }
      return [...prev, stemId];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!url.trim()) {
      setSubmitError("YouTube 링크를 입력해 주세요.");
      return;
    }

    playerRef.current?.stop();
    setIsPlaying(false);
    setCurrentTime(0);
    setIsSubmitting(true);
    setJob(null);

    try {
      const res = await fetch("/api/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: url.trim(),
          model,
          stems: model === "htdemucs_6s" ? selectedStems : undefined,
          smart_clean: smartClean,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "변환 요청에 실패했습니다.");
      }
      setJobId(data.job_id);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "서버 연결에 실패했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePlayPause = () => {
    const player = playerRef.current;
    if (!player) return;
    if (isPlaying) {
      player.pause();
      setIsPlaying(false);
    } else {
      player.play();
      setIsPlaying(true);
    }
  };

  const handleStop = () => {
    playerRef.current?.stop();
    setIsPlaying(false);
    setCurrentTime(0);
  };

  const handleSeek = (timeSec: number) => {
    playerRef.current?.seek(timeSec);
    setCurrentTime(timeSec);
  };

  const toggleMuteTrack = (trackId: string) => {
    setSoloTrack(null);
    setMutedTracks((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      return next;
    });
  };

  const toggleSoloTrack = (trackId: string) => {
    setSoloTrack((prev) => (prev === trackId ? null : trackId));
  };

  const result = job?.status === "completed" ? job.result : null;
  const totalNotes = useMemo(() => {
    if (!result) return 0;
    return result.tracks.reduce((acc, t) => acc + t.note_count, 0);
  }, [result]);

  const isRunning = job !== null && job.status !== "completed" && job.status !== "failed";

  return (
    <div className="min-h-screen bg-[#0b0d14] text-slate-100">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-gradient-to-b from-indigo-600/15 via-violet-600/5 to-transparent" />

      <div className="relative mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Top Nav Back to Touch Piano */}
        <div className="mb-6 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onBackToPiano()}
            className="inline-flex items-center gap-2 rounded-full border border-slate-700/80 bg-slate-900/80 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:border-indigo-400/60 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            달빛의 정원 (터치 피아노로 돌아가기)
          </button>
          <span className="text-xs text-slate-500">YouTube → MIDI · steps.json 변환 스튜디오</span>
        </div>

        {/* Header */}
        <header className="mb-8 text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1 text-xs font-medium text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            Demucs AI 악기 분리 + Basic Pitch MIDI + 발라드 Anchor/Followers 생성
          </div>
          <h1 className="bg-gradient-to-r from-white via-indigo-100 to-violet-300 bg-clip-text text-3xl font-bold tracking-tight text-transparent sm:text-4xl">
            YouTube to MIDI Studio
          </h1>
          <p className="mx-auto mt-2.5 max-w-2xl text-sm text-slate-400">
            유튜브 링크를 변환해 `.mid` 파일이나 달빛의 정원용 `steps.json`을 만들고, 변환 직후
            터치 피아노에서 바로 연주해 보세요.
          </p>
        </header>

        {/* Input Card */}
        <section className="rounded-2xl border border-slate-800/80 bg-[#121624]/90 p-5 shadow-2xl shadow-black/40 backdrop-blur sm:p-7">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Youtube className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-rose-500" />
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... 유튜브 링크를 붙여넣으세요"
                  disabled={isRunning || isSubmitting}
                  className="w-full rounded-xl border border-slate-700/80 bg-[#0b0e18] py-3.5 pl-12 pr-4 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/25 disabled:opacity-60"
                />
              </div>
              <button
                type="submit"
                disabled={isRunning || isSubmitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isRunning || isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    변환 중...
                  </>
                ) : (
                  <>
                    <Music className="h-4 w-4" />
                    MIDI 변환 시작
                  </>
                )}
              </button>
            </div>

            {/* Mode & Stem Selector */}
            <div className="flex flex-col gap-4 border-t border-slate-800/80 pt-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  <Sliders className="h-3.5 w-3.5" />
                  분리 모드:
                </span>
                {[
                  { id: "htdemucs_6s", label: "6트랙 AI 분리" },
                  { id: "htdemucs", label: "4트랙 AI 분리" },
                  { id: "none", label: "분리 없이 빠르게 (피아노 커버 추천)" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isRunning}
                    onClick={() => setModel(opt.id as SeparationModel)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      model === opt.id
                        ? "bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/50"
                        : "bg-slate-800/60 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {model === "htdemucs_6s" && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-500">추출 악기:</span>
                  {STEM_OPTIONS.map((stem) => {
                    const active = selectedStems.includes(stem.id);
                    return (
                      <button
                        key={stem.id}
                        type="button"
                        disabled={isRunning}
                        onClick={() => toggleStemSelection(stem.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? "bg-slate-800 text-slate-100 ring-1 ring-slate-600"
                            : "bg-slate-900/60 text-slate-500 hover:text-slate-300"
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: active ? stem.color : "#475569" }}
                        />
                        {stem.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/70 bg-[#0b0e18]/70 px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                <span className="font-medium">스마트 MIDI 보정</span>
                <span className="hidden text-slate-500 sm:inline">
                  — 고스트 노트 제거 · 화음 40ms 정렬 · 멜로디 볼륨 강조 · 베이스 변화 시 페달 정리
                </span>
              </div>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => setSmartClean((v) => !v)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                  smartClean
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-800 text-slate-400 hover:text-slate-200"
                }`}
              >
                {smartClean ? "켜짐 (추천)" : "꺼짐 (원본)"}
              </button>
            </div>
          </form>

          {submitError && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {submitError}
            </div>
          )}
        </section>

        {/* Progress */}
        {isRunning && job && (
          <section className="mt-6 rounded-2xl border border-indigo-500/30 bg-[#121624] p-6 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
                <span className="text-sm font-semibold text-slate-100">{job.message}</span>
              </div>
              <span className="font-mono text-sm font-semibold text-indigo-300">
                {job.progress}%
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-400 transition-all duration-500"
                style={{ width: `${Math.max(4, job.progress)}%` }}
              />
            </div>
          </section>
        )}

        {job?.status === "failed" && (
          <section className="mt-6 rounded-2xl border border-rose-500/30 bg-rose-950/20 p-5 text-sm text-rose-200">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <div>
                <h3 className="font-semibold text-rose-300">변환 중 오류가 발생했습니다</h3>
                <p className="mt-1 whitespace-pre-wrap text-xs text-rose-200/80">
                  {job.error || job.message}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Conversion Result */}
        {result && job && (
          <section className="mt-8 space-y-6">
            <div className="flex flex-col justify-between gap-5 rounded-2xl border border-slate-800/90 bg-[#121624] p-5 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                {result.metadata.thumbnail && (
                  <img
                    src={result.metadata.thumbnail}
                    alt={result.metadata.title}
                    className="h-16 w-28 shrink-0 rounded-lg object-cover ring-1 ring-slate-700"
                  />
                )}
                <div className="min-w-0">
                  <div className="mb-1 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    변환 완료
                  </div>
                  <h2 className="truncate text-lg font-bold text-white">
                    {result.metadata.title}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    {result.metadata.uploader && <span>{result.metadata.uploader}</span>}
                    <span>길이 {formatTime(result.duration)}</span>
                    <span>추정 템포 ~{result.bpm} BPM</span>
                    <span>총 {totalNotes.toLocaleString()}개 음표</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onBackToPiano(job.job_id)}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
                >
                  <Sparkles className="h-4 w-4" />
                  달빛의 정원에서 바로 연주하기
                </button>
                <a
                  href={result.combined_midi_url}
                  download
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
                >
                  <Download className="h-4 w-4" />
                  MIDI 다운로드
                </a>
              </div>
            </div>

            <BalladTouchStudio jobId={job.job_id} title={result.metadata.title} />

            {/* Track Mixer */}
            <div className="rounded-2xl border border-slate-800/90 bg-[#121624] p-5">
              <h3 className="mb-4 text-sm font-semibold text-slate-200">
                악기별 트랙 믹서 & 개별 다운로드
              </h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {result.tracks.map((track) => {
                  const isSolo = soloTrack === track.id;
                  const isMuted = soloTrack ? !isSolo : mutedTracks.has(track.id);
                  return (
                    <div
                      key={track.id}
                      className={`flex items-center justify-between rounded-xl border p-3.5 transition ${
                        isMuted
                          ? "border-slate-800/60 bg-slate-900/40 opacity-55"
                          : "border-slate-700/80 bg-[#0e1320]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: track.color }}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-slate-100">
                            {track.label}
                          </div>
                          <div className="text-xs text-slate-400">
                            {track.note_count.toLocaleString()} notes
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleSoloTrack(track.id)}
                          className={`rounded-md px-2 py-1 text-xs font-bold ${
                            isSolo
                              ? "bg-amber-400 text-slate-950"
                              : "bg-slate-800 text-slate-400 hover:text-white"
                          }`}
                        >
                          S
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleMuteTrack(track.id)}
                          className={`rounded-md p-1.5 ${
                            isMuted
                              ? "bg-rose-500/20 text-rose-400"
                              : "bg-slate-800 text-slate-300 hover:text-white"
                          }`}
                        >
                          {isMuted ? (
                            <VolumeX className="h-3.5 w-3.5" />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <a
                          href={track.midi_url}
                          download
                          className="rounded-md bg-slate-800 p-1.5 text-slate-300 hover:bg-indigo-600 hover:text-white"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Piano Roll */}
            <div className="rounded-2xl border border-slate-800/90 bg-[#121624] p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handlePlayPause}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-500"
                  >
                    {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-0.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={handleStop}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"
                  >
                    <Square className="h-4 w-4" />
                  </button>
                  <div className="ml-2 font-mono text-sm text-slate-300">
                    <span className="font-semibold text-white">{formatTime(currentTime)}</span>{" "}
                    <span className="text-slate-500">/ {formatTime(result.duration)}</span>
                  </div>
                </div>
                <div className="min-w-[200px] flex-1 px-2">
                  <input
                    type="range"
                    min={0}
                    max={result.duration || 1}
                    step={0.05}
                    value={currentTime}
                    onChange={(e) => handleSeek(parseFloat(e.target.value))}
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-700 accent-indigo-500"
                  />
                </div>
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0b0e18] p-1">
                  <button
                    type="button"
                    onClick={() => setPixelsPerSecond((p) => Math.max(30, p - 18))}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>
                  <span className="px-2 font-mono text-xs text-slate-400">
                    {Math.round((pixelsPerSecond / 72) * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setPixelsPerSecond((p) => Math.min(200, p + 18))}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <PianoRoll
                tracks={result.tracks}
                mutedTracks={mutedTracks}
                soloTrack={soloTrack}
                duration={result.duration}
                currentTime={currentTime}
                isPlaying={isPlaying}
                pixelsPerSecond={pixelsPerSecond}
                onSeek={handleSeek}
              />
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
