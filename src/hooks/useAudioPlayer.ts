import { useCallback, useEffect, useRef, useState } from "react";
import type { RepeatMode, Track } from "../types/music";

const STORAGE = {
  liked: "afterhours:liked",
  queue: "afterhours:queue",
  volume: "afterhours:volume",
  shuffle: "afterhours:shuffle",
  repeat: "afterhours:repeat",
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const stored = localStorage.getItem(key);
    return stored ? (JSON.parse(stored) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function useAudioPlayer() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const playRequestRef = useRef(0);
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [playlist, setPlaylist] = useState<Track[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(() => readStorage(STORAGE.volume, 0.72));
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(() => readStorage(STORAGE.shuffle, false));
  const [repeat, setRepeat] = useState<RepeatMode>(() => readStorage(STORAGE.repeat, "off"));
  const [likedIds, setLikedIds] = useState<string[]>(() => readStorage(STORAGE.liked, []));
  const [queue, setQueue] = useState<Track[]>(() => readStorage(STORAGE.queue, []));
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    localStorage.setItem(STORAGE.volume, JSON.stringify(volume));
  }, [volume]);
  useEffect(() => {
    localStorage.setItem(STORAGE.shuffle, JSON.stringify(shuffle));
  }, [shuffle]);
  useEffect(() => {
    localStorage.setItem(STORAGE.repeat, JSON.stringify(repeat));
  }, [repeat]);
  useEffect(() => {
    localStorage.setItem(STORAGE.liked, JSON.stringify(likedIds));
  }, [likedIds]);
  useEffect(() => {
    localStorage.setItem(STORAGE.queue, JSON.stringify(queue));
  }, [queue]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);
  useEffect(() => {
    if (audioRef.current) audioRef.current.muted = isMuted;
  }, [isMuted]);

  const playTrack = useCallback((track: Track, tracks?: Track[]) => {
    const requestId = ++playRequestRef.current;
    if (tracks?.length) setPlaylist(tracks);
    setCurrentTrack(track);
    setCurrentTime(0);
    setError("");
    setIsLoading(true);
    setIsPlaying(true);
    const audio = audioRef.current;
    if (audio) {
      audio.src = track.previewUrl;
      audio.play().catch((playError: unknown) => {
        if (requestId !== playRequestRef.current) return;
        setIsPlaying(false);
        setIsLoading(false);
        if (!(playError instanceof DOMException && playError.name === "NotAllowedError")) {
          setError("This preview could not be played here. It may be unavailable in your region or browser.");
        }
      });
    }
  }, []);

  const startPlayback = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    setError("");
    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
      setError("Playback was interrupted. Tap play to try again.");
    }
  }, [currentTrack]);

  const pausePlayback = useCallback(() => {
    audioRef.current?.pause();
    setIsPlaying(false);
  }, []);

  const togglePlay = useCallback(() => {
    if (audioRef.current?.paused) void startPlayback();
    else pausePlayback();
  }, [pausePlayback, startPlayback]);

  const nextTrack = useCallback(() => {
    if (!currentTrack) return;
    if (queue.length) {
      const next = queue[0];
      setQueue((items) => items.slice(1));
      void playTrack(next);
      return;
    }
    if (shuffle && playlist.length > 1) {
      const choices = playlist.filter((track) => track.id !== currentTrack.id);
      void playTrack(choices[Math.floor(Math.random() * choices.length)]);
      return;
    }
    const index = playlist.findIndex((track) => track.id === currentTrack.id);
    if (index >= 0 && (index < playlist.length - 1 || repeat === "all")) {
      void playTrack(playlist[(index + 1) % playlist.length]);
    } else {
      setIsPlaying(false);
    }
  }, [currentTrack, playTrack, playlist, queue, repeat, shuffle]);

  useEffect(() => {
    if (!currentTrack || shuffle) return;
    let upcoming = queue[0];
    if (!upcoming) {
      const index = playlist.findIndex((track) => track.id === currentTrack.id);
      if (index >= 0 && index < playlist.length - 1) upcoming = playlist[index + 1];
      else if (repeat === "all" && playlist.length > 1) upcoming = playlist[0];
    }
    if (!upcoming) return;

    const preload = new Audio();
    preload.preload = "auto";
    preload.src = upcoming.previewUrl;
    preload.load();
    return () => {
      preload.pause();
      preload.removeAttribute("src");
      preload.load();
    };
  }, [currentTrack, playlist, queue, repeat, shuffle]);

  const previousTrack = useCallback(() => {
    if (!currentTrack) return;
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    const index = playlist.findIndex((track) => track.id === currentTrack.id);
    if (index > 0) void playTrack(playlist[index - 1]);
    else if (repeat === "all" && playlist.length) void playTrack(playlist[playlist.length - 1]);
    else if (audio) audio.currentTime = 0;
  }, [currentTrack, playTrack, playlist, repeat]);

  const seek = useCallback((time: number) => {
    if (audioRef.current) audioRef.current.currentTime = time;
    setCurrentTime(time);
  }, []);

  const toggleLike = useCallback((trackId: string) => {
    setLikedIds((ids) => ids.includes(trackId) ? ids.filter((id) => id !== trackId) : [...ids, trackId]);
  }, []);

  const addToQueue = useCallback((track: Track) => {
    setQueue((items) => items.some((item) => item.id === track.id) ? items : [...items, track]);
  }, []);

  const removeFromQueue = useCallback((trackId: string) => {
    setQueue((items) => items.filter((item) => item.id !== trackId));
  }, []);

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    if (currentTrack) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album,
        artwork: [96, 128, 192, 256, 384, 512].map((size) => ({
          src: currentTrack.artwork.replace("600x600bb", `${size}x${size}bb`),
          sizes: `${size}x${size}`,
          type: "image/jpeg",
        })),
      });
    }
    navigator.mediaSession.setActionHandler("play", () => void startPlayback());
    navigator.mediaSession.setActionHandler("pause", pausePlayback);
    navigator.mediaSession.setActionHandler("previoustrack", previousTrack);
    navigator.mediaSession.setActionHandler("nexttrack", nextTrack);
    navigator.mediaSession.setActionHandler("seekto", (details) => {
      if (details.seekTime !== undefined) seek(details.seekTime);
    });
    return () => {
      for (const action of ["play", "pause", "previoustrack", "nexttrack", "seekto"] as MediaSessionAction[]) {
        navigator.mediaSession.setActionHandler(action, null);
      }
    };
  }, [currentTrack, nextTrack, pausePlayback, previousTrack, seek, startPlayback]);

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";
    if (duration > 0) {
      navigator.mediaSession.setPositionState?.({
        duration,
        playbackRate: 1,
        position: Math.min(currentTime, duration),
      });
    }
  }, [currentTime, duration, isPlaying]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const updateTime = () => setCurrentTime(audio.currentTime);
    const updateDuration = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const ended = () => {
      if (repeat === "one") {
        audio.currentTime = 0;
        void audio.play();
      } else {
        nextTrack();
      }
    };
    const failed = () => {
      setIsLoading(false);
      setIsPlaying(false);
      setError("Something went wrong while loading this preview. Try another track.");
    };
    const canPlay = () => {
      setIsLoading(false);
      setError("");
    };
    audio.addEventListener("timeupdate", updateTime);
    audio.addEventListener("loadedmetadata", updateDuration);
    audio.addEventListener("durationchange", updateDuration);
    audio.addEventListener("ended", ended);
    audio.addEventListener("error", failed);
    audio.addEventListener("canplay", canPlay);
    return () => {
      audio.removeEventListener("timeupdate", updateTime);
      audio.removeEventListener("loadedmetadata", updateDuration);
      audio.removeEventListener("durationchange", updateDuration);
      audio.removeEventListener("ended", ended);
      audio.removeEventListener("error", failed);
      audio.removeEventListener("canplay", canPlay);
    };
  }, [nextTrack, repeat]);

  useEffect(() => () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }, []);

  const toggleMute = useCallback(() => setIsMuted((muted) => !muted), []);

  return {
    audioRef, currentTrack, playlist, isPlaying, isLoading, error, currentTime, duration,
    volume, setVolume, isMuted, setIsMuted, shuffle, setShuffle, repeat, setRepeat,
    likedIds, queue, isQueueOpen, setIsQueueOpen, isExpanded, setIsExpanded,
    playTrack, togglePlay, nextTrack, previousTrack, seek, toggleLike, addToQueue, removeFromQueue,
    toggleMute,
  };
}
