import React, { useEffect, useRef, useState } from "react";
import { Download, Pause, Play, RotateCcw, Sparkles, Volume2 } from "lucide-react";
import {
  BalladTouchEngine,
  type BalladStepsPayload,
  type MusicStep,
} from "../audio/BalladTouchEngine";

interface BalladTouchStudioProps {
  jobId: string;
  title: string;
}

export const BalladTouchStudio: React.FC<BalladTouchStudioProps> = ({ jobId, title }) => {
  const [profile, setProfile] = useState<"ballad_arp" | "ballad_pulse">("ballad_arp");
  const [granularity, setGranularity] = useState<"beat" | "half_bar">("beat");
  const [payload, setPayload] = useState<BalladStepsPayload | null>(null);
  const [loadingSteps, setLoadingSteps] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sampleProgress, setSampleProgress] = useState<{ loaded: number; total: number }>({
    loaded: 0,
    total: 26,
  });
  const [audioReady, setAudioReady] = useState(false);
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [totalSteps, setTotalSteps] = useState(0);
  const [ambientGlow, setAmbientGlow] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [cooldownMs, setCooldownMs] = useState(120);

  const engineRef = useRef<BalladTouchEngine | null>(null);
  const autoTimerRef = useRef<number | null>(null);
  const glowTimerRef = useRef<number | null>(null);

  if (!engineRef.current) {
    engineRef.current = new BalladTouchEngine({
      onAnchorPlay: (_step: MusicStep, index: number, total: number) => {
        setCurrentStepIdx(index + 1);
        setTotalSteps(total);
        setAmbientGlow(1);
        if (glowTimerRef.current) window.clearTimeout(glowTimerRef.current);
        glowTimerRef.current = window.setTimeout(() => setAmbientGlow(0.18), 320);
      },
      onFollowerPlay: () => {
        setAmbientGlow(0.65);
        if (glowTimerRef.current) window.clearTimeout(glowTimerRef.current);
        glowTimerRef.current = window.setTimeout(() => setAmbientGlow(0.12), 220);
      },
    });
  }

  // Fetch steps.json whenever jobId, profile, or granularity changes
  useEffect(() => {
    let cancelled = false;
    const fetchSteps = async () => {
      setLoadingSteps(true);
      setError(null);
      stopAutoPlay();
      try {
        const res = await fetch(
          `/api/jobs/${encodeURIComponent(jobId)}/steps?profile=${profile}&granularity=${granularity}`,
        );
        if (!res.ok) {
          throw new Error("스텝 데이터를 불러오지 못했습니다.");
        }
        const data: BalladStepsPayload = await res.json();
        if (cancelled) return;
        setPayload(data);
        setTotalSteps(data.steps.length);
        setCurrentStepIdx(0);
        engineRef.current?.loadPayload(data, { loop: true });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
        }
      } finally {
        if (!cancelled) setLoadingSteps(false);
      }
    };
    void fetchSteps();
    return () => {
      cancelled = true;
    };
  }, [jobId, profile, granularity]);

  useEffect(() => {
    engineRef.current?.updateGuard({ cooldownMs, edgeSafeZonePx: 32 });
  }, [cooldownMs]);

  useEffect(() => {
    return () => {
      stopAutoPlay();
      engineRef.current?.stopAll(80);
    };
  }, []);

  const ensureAudioInitialized = async () => {
    const engine = engineRef.current;
    if (!engine) return;
    await engine.init(0.32);
    if (!audioReady) {
      setAudioReady(true);
      void engine.loadSalamanderSamples(undefined, (loaded, total) => {
        setSampleProgress({ loaded, total });
      });
    }
  };

  const stopAutoPlay = () => {
    if (autoTimerRef.current !== null) {
      window.clearInterval(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    setIsAutoPlaying(false);
  };

  const handleToggleAutoPlay = async () => {
    if (isAutoPlaying) {
      stopAutoPlay();
      engineRef.current?.stopAll(140);
      return;
    }
    await ensureAudioInitialized();
    const intervalMs = granularity === "half_bar" ? 1150 : 620;
    setIsAutoPlaying(true);
    engineRef.current?.triggerNextStep();
    autoTimerRef.current = window.setInterval(() => {
      engineRef.current?.triggerNextStep();
    }, intervalMs);
  };

  const handlePadPointerDown = async (e: React.PointerEvent<HTMLDivElement>) => {
    if (isAutoPlaying) stopAutoPlay();
    await ensureAudioInitialized();
    engineRef.current?.handlePointerDown(e);
  };

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.code === "Space" || e.code === "Enter") {
      e.preventDefault();
      if (isAutoPlaying) stopAutoPlay();
      await ensureAudioInitialized();
      engineRef.current?.triggerNextStep();
    }
  };

  const handleReset = () => {
    stopAutoPlay();
    engineRef.current?.reset();
    setCurrentStepIdx(0);
    setAmbientGlow(0);
  };

  const downloadUrl = `/api/jobs/${encodeURIComponent(jobId)}/steps?profile=${profile}&granularity=${granularity}&download=true`;
  const progressPct = totalSteps > 0 ? Math.min(100, Math.round((currentStepIdx / totalSteps) * 100)) : 0;

  return (
    <div className="rounded-2xl border border-indigo-500/30 bg-[#101526] p-5 shadow-2xl">
      {/* Header & Controls */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            달빛의 정원 · 발라드 Anchor + Followers 터치 연주
          </div>
          <h3 className="mt-0.5 text-base font-bold text-white">{title}</h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Profile Toggle */}
          <div className="inline-flex rounded-lg border border-slate-700/80 bg-[#0b0e18] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setProfile("ballad_pulse")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                profile === "ballad_pulse"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              ballad_pulse (Imagine류)
            </button>
            <button
              type="button"
              onClick={() => setProfile("ballad_arp")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                profile === "ballad_arp"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              ballad_arp (아르페지오류)
            </button>
          </div>

          {/* Granularity Toggle */}
          <div className="inline-flex rounded-lg border border-slate-700/80 bg-[#0b0e18] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setGranularity("beat")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                granularity === "beat"
                  ? "bg-violet-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              1박 (beat)
            </button>
            <button
              type="button"
              onClick={() => setGranularity("half_bar")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                granularity === "half_bar"
                  ? "bg-violet-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              2박 (half_bar)
            </button>
          </div>

          <a
            href={downloadUrl}
            download
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/25"
          >
            <Download className="h-3.5 w-3.5" />
            steps.json
          </a>
        </div>
      </div>

      {/* Sub-bar: Auto-play, Reset, Debounce, Salamander Status */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#0b0f1c] px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loadingSteps || !payload}
            onClick={() => void handleToggleAutoPlay()}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
              isAutoPlaying
                ? "bg-amber-500 text-slate-950 hover:bg-amber-400"
                : "bg-indigo-600 text-white hover:bg-indigo-500"
            }`}
          >
            {isAutoPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isAutoPlaying ? "자동 연주 정지" : "자동 연주 미리듣기"}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            처음으로
          </button>

          <label className="ml-2 flex items-center gap-1.5 text-slate-400">
            <span>연타 방어:</span>
            <select
              value={cooldownMs}
              onChange={(e) => setCooldownMs(Number(e.target.value))}
              className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-slate-200"
            >
              <option value={60}>60ms (빠름)</option>
              <option value={120}>120ms (기본)</option>
              <option value={200}>200ms (여유)</option>
              <option value={300}>300ms (강함)</option>
            </select>
          </label>
        </div>

        <div className="flex items-center gap-2 text-slate-400">
          <Volume2 className="h-3.5 w-3.5 text-indigo-400" />
          <span>
            {sampleProgress.loaded >= sampleProgress.total
              ? "Salamander 그랜드 피아노 준비됨"
              : audioReady
                ? `피아노 음원 로딩 (${sampleProgress.loaded}/${sampleProgress.total})`
                : "터치 시 Salamander 피아노 자동 로드"}
          </span>
        </div>
      </div>

      {error && (
        <div className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Ambient Touch Surface — No finger-location ripples, whole-space resonance */}
      <div
        role="button"
        tabIndex={0}
        onPointerDown={(e) => void handlePadPointerDown(e)}
        onKeyDown={(e) => void handleKeyDown(e)}
        style={{
          touchAction: "none",
          background: `radial-gradient(circle at 50% 45%, rgba(129, 140, 248, ${
            0.12 + ambientGlow * 0.28
          }), rgba(15, 23, 42, 0.96) 72%)`,
        }}
        className="relative flex min-h-[210px] w-full cursor-pointer select-none flex-col items-center justify-center rounded-2xl border border-indigo-400/25 px-6 py-8 text-center transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-indigo-400/60"
      >
        {/* Subtle rising moon progress indicator */}
        <div
          className="pointer-events-none mb-4 h-12 w-12 rounded-full transition-all duration-300"
          style={{
            background:
              "radial-gradient(circle, rgba(224,231,255,0.95) 0%, rgba(129,140,248,0.45) 55%, rgba(129,140,248,0) 100%)",
            transform: `scale(${1 + ambientGlow * 0.22})`,
            boxShadow: `0 0 ${18 + ambientGlow * 36}px rgba(129, 140, 248, ${
              0.35 + ambientGlow * 0.45
            })`,
          }}
        />

        <div className="text-base font-semibold text-indigo-100">
          {loadingSteps
            ? "발라드 스텝 생성 중..."
            : "아무 곳이나 편하게 터치하거나 스페이스바를 눌러 연주하세요"}
        </div>
        <p className="mt-1.5 text-xs text-slate-400">
          손을 멈추면 여운과 함께 기다려 줍니다 · Edge Safe Zone 32px 적용 ·{" "}
          <span className="font-mono text-indigo-300">
            {currentStepIdx} / {totalSteps} steps ({progressPct}%)
          </span>
        </p>

        {/* Bottom subtle progress bar */}
        <div className="mt-6 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-slate-800/80">
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-violet-300 transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
};
