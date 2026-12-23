import { useCallback, useEffect, useState } from "react";
import {
  MoonlightTouchPiano,
  type SavedJobItem,
} from "./components/MoonlightTouchPiano";
import { YoutubeMidiStudio } from "./components/YoutubeMidiStudio";

type AppRoute = "piano" | "studio";

function getRouteFromPath(): AppRoute {
  return window.location.pathname.startsWith("/studio") ? "studio" : "piano";
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(getRouteFromPath);
  const [savedJobs, setSavedJobs] = useState<SavedJobItem[]>([]);
  const [pianoSongId, setPianoSongId] = useState<string | undefined>(undefined);

  const fetchSavedJobs = useCallback(() => {
    const host = window.location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") return;
    fetch("/api/saved-jobs")
      .then((r) => (r.ok ? r.json() : []))
      .then((list: SavedJobItem[]) => setSavedJobs(list))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchSavedJobs();
  }, [fetchSavedJobs]);

  useEffect(() => {
    const onPopState = () => setRoute(getRouteFromPath());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = (next: AppRoute, jobIdToPlay?: string) => {
    if (jobIdToPlay) {
      setPianoSongId(`job:${jobIdToPlay}`);
    }
    const targetPath = next === "studio" ? "/studio" : "/";
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, "", targetPath);
    }
    setRoute(next);
  };

  if (route === "studio") {
    return (
      <YoutubeMidiStudio
        onBackToPiano={(jobIdToPlay) => {
          fetchSavedJobs();
          navigate("piano", jobIdToPlay);
        }}
        onJobCompleted={fetchSavedJobs}
      />
    );
  }

  return (
    <MoonlightTouchPiano
      initialSongId={pianoSongId}
      savedJobs={savedJobs}
      onOpenStudio={() => navigate("studio")}
    />
  );
}
