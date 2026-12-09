import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown, ArrowRight, AudioLines, Check, ChevronLeft, ChevronRight, Clock3,
  Disc3, Heart, Home, ListMusic, LoaderCircle, Maximize2, Menu, Minimize2, Music2, PanelLeftClose, PanelLeftOpen, Pause, Play, Plus, Repeat,
  Repeat1, Search, Shuffle, SkipBack, SkipForward, Sparkles, Volume1, Volume2,
  VolumeX, X,
} from "lucide-react";
import { useAudioPlayer } from "./hooks/useAudioPlayer";
import { getDiscovery, getTrack, getTracksByIds, searchTracks } from "./services/musicCatalog";
import type { CatalogSection, RepeatMode, Track } from "./types/music";
import type { FormEvent, CSSProperties } from "react";

type View = "home" | "liked";

const genres = [
  { label: "Dream pop", query: "dream pop", color: "lavender" },
  { label: "Indie", query: "indie", color: "lime" },
  { label: "R&B", query: "r&b", color: "peach" },
  { label: "Electronic", query: "electronic", color: "blue" },
  { label: "Jazz", query: "jazz", color: "pink" },
  { label: "Hip-hop", query: "hip hop", color: "gold" },
];

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "0:00";
  const mins = Math.floor(seconds / 60);
  return `${mins}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function readRecentSearches(): string[] {
  try {
    const saved = localStorage.getItem("afterhours:recent-searches");
    const parsed: unknown = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}

function Art({ track, className = "" }: { track: Track; className?: string }) {
  return (
    <img
      className={`artwork ${className}`}
      src={track.artwork}
      alt={`${track.album} by ${track.artist}`}
      loading="lazy"
      onError={(event) => {
        event.currentTarget.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400'%3E%3Crect width='400' height='400' fill='%23262626'/%3E%3Cpath d='M200 112v137a42 42 0 1 1-24-38V152l108-24v97a42 42 0 1 1-24-38v-99z' fill='%239c9c9c'/%3E%3C/svg%3E";
      }}
    />
  );
}

function TrackCard({
  track,
  index,
  currentTrack,
  isPlaying,
  liked,
  onPlay,
  onLike,
  onQueue,
}: {
  track: Track;
  index: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  liked: boolean;
  onPlay: (track: Track) => void;
  onLike: (id: string) => void;
  onQueue: (track: Track) => void;
}) {
  const active = currentTrack?.id === track.id;
  return (
    <article className={`track-card ${active ? "is-current" : ""}`}>
      <div className="card-art-wrap">
        <button className="card-art-button" onClick={() => onPlay(track)} aria-label={`Play ${track.title} by ${track.artist}`}>
          <Art track={track} />
          <span className="card-play">{active && isPlaying ? <AudioLines size={22} /> : <Play size={22} fill="currentColor" />}</span>
        </button>
        {active && <span className="playing-badge"><AudioLines size={12} /> PLAYING</span>}
      </div>
      <div className="track-info">
        <button className="track-title" onClick={() => onPlay(track)} title={track.title}>{track.title}</button>
        <span className="track-artist">{track.artist}</span>
      </div>
      <div className="card-actions">
        <button className={`icon-button like-button ${liked ? "liked" : ""}`} onClick={() => onLike(track.id)} aria-label={liked ? `Unlike ${track.title}` : `Like ${track.title}`}>
          <Heart size={16} fill={liked ? "currentColor" : "none"} />
        </button>
        <button className="icon-button" onClick={() => onQueue(track)} aria-label={`Add ${track.title} to queue`} title="Add to queue"><Plus size={18} /></button>
      </div>
      <span className="card-index">{String(index + 1).padStart(2, "0")}</span>
    </article>
  );
}

function LoadingCards() {
  return <div className="track-grid">{[0, 1, 2, 3].map((item) => <div className="skeleton-card" key={item}><div className="skeleton-art" /><div className="skeleton-line" /><div className="skeleton-line short" /></div>)}</div>;
}

function App() {
  const player = useAudioPlayer();
  const initialParams = new URLSearchParams(window.location.search);
  const [query, setQuery] = useState(initialParams.get("q") || "");
  const [view, setView] = useState<View>("home");
  const [sections, setSections] = useState<CatalogSection[]>([]);
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [discoveryLoading, setDiscoveryLoading] = useState(true);
  const [searchError, setSearchError] = useState("");
  const [discoveryError, setDiscoveryError] = useState("");
  const [recentSearches, setRecentSearches] = useState(readRecentSearches);
  const [knownTracks, setKnownTracks] = useState<Record<string, Track>>({});
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem("afterhours:sidebar-collapsed") === "1"; } catch { return false; }
  });
  const toggleSidebar = useCallback(() => setSidebarCollapsed((value) => !value), []);
  const searchRef = useRef<HTMLInputElement>(null);

  const registerTracks = useCallback((tracks: Track[]) => {
    setKnownTracks((current) => {
      const next = { ...current };
      for (const track of tracks) next[track.id] = track;
      return next;
    });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getDiscovery(controller.signal)
      .then((result) => {
        setSections(result);
        registerTracks(result.flatMap((section) => section.tracks));
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setDiscoveryError(error instanceof Error ? error.message : "Could not load music right now.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setDiscoveryLoading(false);
      });
    return () => controller.abort();
  }, [registerTracks]);

  useEffect(() => {
    const term = query.trim();
    if (!term) {
      setSearchResults([]);
      setSearchLoading(false);
      setSearchError("");
      return;
    }
    const controller = new AbortController();
    setSearchLoading(true);
    setSearchError("");
    const timeout = window.setTimeout(() => {
      searchTracks(term, controller.signal)
        .then((tracks) => {
          setSearchResults(tracks);
          registerTracks(tracks);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
          setSearchError(error instanceof Error ? error.message : "Search is unavailable. Please try again.");
          setSearchResults([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearchLoading(false);
        });
    }, 280);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [query, registerTracks]);

  useEffect(() => {
    const trackId = new URLSearchParams(window.location.search).get("track");
    if (!trackId) return;
    const controller = new AbortController();
    getTrack(trackId, controller.signal)
      .then((track) => {
        if (track) {
          registerTracks([track]);
          player.playTrack(track);
        }
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setSearchError(error instanceof Error ? error.message : "The shared track could not be loaded.");
        }
      });
    return () => controller.abort();
  // The URL is intentionally read once so a shared link starts playing once on load.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const missing = player.likedIds.filter((id) => !knownTracks[id]);
    if (!missing.length || view !== "liked") return;
    const controller = new AbortController();
    getTracksByIds(missing, controller.signal)
      .then(registerTracks)
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setSearchError(error instanceof Error ? error.message : "Could not load liked tracks.");
        }
      });
    return () => controller.abort();
  }, [knownTracks, player.likedIds, registerTracks, view]);

  useEffect(() => {
    try { localStorage.setItem("afterhours:sidebar-collapsed", sidebarCollapsed ? "1" : "0"); } catch { /* storage unavailable */ }
  }, [sidebarCollapsed]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target?.isContentEditable;
      if (isTyping || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code === "Space") {
        event.preventDefault();
        void player.togglePlay();
      } else if (event.key === "ArrowLeft" && player.currentTrack) {
        event.preventDefault();
        player.seek(Math.max(0, player.currentTime - 5));
      } else if (event.key === "ArrowRight" && player.currentTrack) {
        event.preventDefault();
        player.seek(Math.min(player.duration || Infinity, player.currentTime + 5));
      } else if (event.key.toLowerCase() === "m") {
        player.toggleMute();
      } else if (event.key === "[") {
        event.preventDefault();
        toggleSidebar();
      } else if (event.key === "/" && !isTyping) {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key === "Escape") {
        player.setIsQueueOpen(false);
        player.setIsExpanded(false);
        setSearchFocused(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [player]);

  const likedTracks = useMemo(() => player.likedIds.map((id) => knownTracks[id]).filter((track): track is Track => Boolean(track)), [knownTracks, player.likedIds]);
  const isSearching = Boolean(query.trim());

  const playTrack = useCallback((track: Track, tracks?: Track[]) => {
    registerTracks(tracks || [track]);
    player.playTrack(track, tracks);
    const url = new URL(window.location.href);
    url.searchParams.set("track", track.id);
    if (query.trim()) url.searchParams.set("q", query.trim());
    window.history.replaceState({}, "", url);
  }, [player, query, registerTracks]);

  const updateQuery = (value: string) => {
    setQuery(value);
    setView("home");
    const url = new URL(window.location.href);
    if (value.trim()) url.searchParams.set("q", value);
    else url.searchParams.delete("q");
    url.searchParams.delete("track");
    window.history.replaceState({}, "", url);
  };

  const saveRecentSearch = (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    const next = [trimmed, ...recentSearches.filter((item) => item.toLowerCase() !== trimmed.toLowerCase())].slice(0, 6);
    setRecentSearches(next);
    localStorage.setItem("afterhours:recent-searches", JSON.stringify(next));
  };

  const openLiked = () => {
    setView("liked");
    setMobileNavOpen(false);
    setSearchFocused(false);
  };

  const openHome = () => {
    setView("home");
    updateQuery("");
    setMobileNavOpen(false);
  };

  const onSearchSubmit = (event: FormEvent) => {
    event.preventDefault();
    saveRecentSearch(query);
    setSearchFocused(false);
  };

  const onGenre = (term: string) => {
    updateQuery(term);
    saveRecentSearch(term);
    searchRef.current?.focus();
  };

  const handlePlay = (track: Track, tracks?: Track[]) => {
    playTrack(track, tracks);
    setSearchFocused(false);
  };

  const queueTracks = player.queue;
  const repeatLabel: Record<RepeatMode, string> = { off: "Repeat off", all: "Repeat all", one: "Repeat one" };

  return (
    <div className={`app-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      <aside id="main-sidebar" className={`sidebar ${mobileNavOpen ? "mobile-open" : ""}`} aria-label="Main navigation">
        <button className="brand" onClick={openHome} aria-label="Afterhours home">
          <span className="brand-mark"><AudioLines size={19} strokeWidth={2.2} /></span>
          <span>afterhours<span className="brand-period">.</span></span>
        </button>
        <div className="sidebar-label">YOUR SPACE</div>
        <nav className="side-nav">
          <button className={`nav-item ${view === "home" ? "selected" : ""}`} onClick={openHome}><Home size={18} /><span>Discover</span></button>
          <button className={`nav-item ${view === "liked" ? "selected" : ""}`} onClick={openLiked}><Heart size={18} /><span>Liked songs</span><span className="nav-count">{player.likedIds.length || ""}</span></button>
        </nav>
        <div className="sidebar-divider" />
        <div className="sidebar-label">MADE FOR THIS MOMENT</div>
        <button className="mood-link" onClick={() => onGenre("chill indie")}><span className="mood-dot mint" />Soft focus</button>
        <button className="mood-link" onClick={() => onGenre("late night r&b")}><span className="mood-dot violet" />After dark</button>
        <button className="mood-link" onClick={() => onGenre("upbeat pop")}><span className="mood-dot orange" />Good energy</button>
        <div className="sidebar-bottom">
          <div className="privacy-chip"><span className="privacy-dot" />No account. No noise.</div>
          <p>Your listening stays yours.<br />Saved on this device only.</p>
        </div>
      </aside>
      {mobileNavOpen && <button className="nav-backdrop" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" />}

      <main className="main-content">
        <header className="topbar">
          <button className="mobile-menu icon-button" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation"><Menu size={21} /></button>
          <button
            className="sidebar-toggle icon-button"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? "Show sidebar" : "Hide sidebar"}
            aria-controls="main-sidebar"
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? "Show sidebar ( [ )" : "Hide sidebar ( [ )"}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
          </button>
          <div className="history-buttons">
            <button className="round-control" aria-label="Go back" onClick={() => window.history.back()}><ChevronLeft size={19} /></button>
            <button className="round-control" aria-label="Go forward" onClick={() => window.history.forward()}><ChevronRight size={19} /></button>
          </div>
          <form className={`search-box ${searchFocused ? "search-active" : ""}`} onSubmit={onSearchSubmit} role="search">
            <Search size={18} />
            <input ref={searchRef} value={query} onChange={(event) => updateQuery(event.target.value)} onFocus={() => setSearchFocused(true)}
              onBlur={() => window.setTimeout(() => setSearchFocused(false), 150)} aria-label="Search tracks, artists, albums, or genres"
              placeholder="Search songs, artists, albums..." />
            {query ? <button type="button" className="search-clear" onMouseDown={(event) => event.preventDefault()} onClick={() => updateQuery("")} aria-label="Clear search"><X size={16} /></button> :
              <span className="search-shortcut">/</span>}
            {searchFocused && !query && recentSearches.length > 0 && (
              <div className="search-popover">
                <span className="popover-label"><Clock3 size={13} /> RECENT SEARCHES</span>
                {recentSearches.map((term) => <button key={term} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => { updateQuery(term); saveRecentSearch(term); setSearchFocused(false); }}><Search size={14} />{term}<ArrowDown size={13} /></button>)}
              </div>
            )}
          </form>
          <div className="topbar-note"><span className="online-dot" /> Free to listen <span className="note-divider">·</span> no sign-up</div>
        </header>

        <div className="content-scroll">
          {view === "home" && !isSearching && (
            <>
              <section className="hero">
                <div className="hero-glow" />
                <div className="hero-content">
                  <div className="eyebrow"><Sparkles size={13} /> YOUR SOUND, NO STRINGS</div>
                  <h1>Find your<br /><span>next favorite.</span></h1>
                  <p>Good music, right when you need it.<br />Press play — there’s nothing to sign up for.</p>
                  <button className="hero-button" onClick={() => sections[0]?.tracks[0] && handlePlay(sections[0].tracks[0], sections[0].tracks)}>
                    <Play size={15} fill="currentColor" /> {player.isPlaying ? "Keep listening" : "Surprise me"}
                  </button>
                </div>
                <div className="hero-art-stack" aria-hidden="true">
                  {sections[0]?.tracks.slice(0, 3).map((track, index) => <img key={track.id} src={track.artwork} alt="" className={`hero-art hero-art-${index + 1}`} />)}
                  <div className="hero-orbit"><AudioLines size={23} /></div>
                </div>
                <div className="hero-footnote"><span>01</span> A better kind of background noise <span className="footnote-line" /></div>
              </section>

              <section className="genre-section">
                <div className="genre-heading"><div><span className="eyebrow muted-eyebrow">FOLLOW THE FEELING</span><h2>Pick a mood.</h2></div><p>Where should we take you?</p></div>
                <div className="genre-chips">{genres.map((genre) => <button key={genre.label} className={`genre-chip ${genre.color}`} onClick={() => onGenre(genre.query)}><span className="chip-dot" />{genre.label}<ArrowRight size={14} /></button>)}</div>
              </section>

              {discoveryError && <div className="notice error-notice"><span>{discoveryError}</span><button onClick={() => window.location.reload()}>Try again</button></div>}
              {sections.map((section, index) => (
                <section key={section.title} className={`music-section discovery-section section-${index}`}>
                  <div className="section-heading"><div><div className="section-kicker">{index === 0 ? "THE PULSE" : index === 1 ? "JUST LANDED" : "SET THE SCENE"}</div><h2>{section.title}</h2><p>{section.subtitle}</p></div>
                    {section.tracks.length > 4 && <button className="text-button" onClick={() => handlePlay(section.tracks[0], section.tracks)}>Play all <ArrowRight size={15} /></button>}
                  </div>
                  {discoveryLoading && !section.tracks.length ? <LoadingCards /> :
                    <div className="track-grid">{section.tracks.slice(0, 8).map((track, trackIndex) => <TrackCard key={track.id} track={track} index={trackIndex}
                      currentTrack={player.currentTrack} isPlaying={player.isPlaying} liked={player.likedIds.includes(track.id)}
                      onPlay={() => handlePlay(track, section.tracks)} onLike={player.toggleLike} onQueue={player.addToQueue} />)}</div>}
                </section>
              ))}
              <footer className="page-footer"><span className="brand-mini"><AudioLines size={14} /> afterhours<span>.</span></span><span>Music for right now. Nothing to sign up for.</span><span>Made for listening, not logging in.</span></footer>
            </>
          )}

          {view === "home" && isSearching && (
            <div className="results-view">
              <div className="results-heading"><div className="section-kicker">YOUR SEARCH</div><h1>Results for <span>“{query.trim()}”</span></h1>
                <p>Tracks, artists, albums &amp; sounds. Hit play on anything.</p></div>
              {searchError && <div className="notice error-notice">{searchError}<button onClick={() => updateQuery(query)}>Try again</button></div>}
              {searchLoading ? <LoadingCards /> : searchResults.length ? <div className="results-list">
                {searchResults.map((track) => <div className={`result-row ${player.currentTrack?.id === track.id ? "row-current" : ""}`} key={track.id}>
                  <button className="result-play" onClick={() => handlePlay(track, searchResults)} aria-label={`Play ${track.title}`}>
                    {player.currentTrack?.id === track.id && player.isPlaying ? <AudioLines size={17} /> : <Play size={17} fill="currentColor" />}
                  </button>
                  <Art track={track} className="result-art" />
                  <button className="result-track" onClick={() => handlePlay(track, searchResults)}><strong>{track.title}</strong><span>{track.artist}</span></button>
                  <span className="result-album">{track.album}</span><span className="result-genre">{track.genre}</span>
                  <span className="result-duration">{track.durationMs ? formatTime(track.durationMs / 1000) : "Preview"}</span>
                  <button className={`icon-button like-button ${player.likedIds.includes(track.id) ? "liked" : ""}`} onClick={() => player.toggleLike(track.id)} aria-label="Like track"><Heart size={16} fill={player.likedIds.includes(track.id) ? "currentColor" : "none"} /></button>
                  <button className="icon-button" onClick={() => player.addToQueue(track)} aria-label="Add to queue"><Plus size={18} /></button>
                </div>)}
              </div> : !searchError && !searchLoading ? <div className="empty-state"><span className="empty-icon"><Music2 size={26} /></span><h2>No matches just yet.</h2><p>Try a different title, artist, album, or genre.</p><div className="suggested-searches">{genres.slice(0, 3).map((genre) => <button key={genre.label} onClick={() => onGenre(genre.query)}>{genre.label}</button>)}</div></div> : null}
            </div>
          )}

          {view === "liked" && (
            <div className="liked-view">
              <div className="liked-hero"><div className="liked-icon"><Heart size={34} fill="currentColor" /></div><div><div className="section-kicker">YOUR COLLECTION</div><h1>Liked songs</h1><p>{player.likedIds.length} {player.likedIds.length === 1 ? "track" : "tracks"} saved on this device</p></div>
                {likedTracks.length > 0 && <button className="hero-button" onClick={() => handlePlay(likedTracks[0], likedTracks)}><Play size={15} fill="currentColor" /> Play all</button>}
              </div>
              {likedTracks.length ? <div className="results-list">{likedTracks.map((track) => <div className="result-row" key={track.id}>
                <button className="result-play" onClick={() => handlePlay(track, likedTracks)} aria-label={`Play ${track.title}`}><Play size={17} fill="currentColor" /></button><Art track={track} className="result-art" />
                <button className="result-track" onClick={() => handlePlay(track, likedTracks)}><strong>{track.title}</strong><span>{track.artist}</span></button><span className="result-album">{track.album}</span>
                <span className="result-duration">{track.durationMs ? formatTime(track.durationMs / 1000) : "Preview"}</span>
                <button className="icon-button liked" onClick={() => player.toggleLike(track.id)} aria-label={`Unlike ${track.title}`}><Heart size={16} fill="currentColor" /></button><button className="icon-button" onClick={() => player.addToQueue(track)} aria-label="Add to queue"><Plus size={18} /></button>
              </div>)}</div> : <div className="empty-state"><span className="empty-icon"><Heart size={26} /></span><h2>A little love goes a long way.</h2><p>Tap the heart on any track and it’ll be waiting here.</p><button className="text-button" onClick={openHome}>Find something to love <ArrowRight size={15} /></button></div>}
            </div>
          )}
        </div>
      </main>

      {player.error && <div className="playback-toast" role="status"><span className="toast-dot" />{player.error}<button onClick={() => player.togglePlay()} aria-label="Retry playback"><Play size={14} /></button></div>}

      <div className="player-bar" aria-label="Audio player">
        <div className="now-playing">
          {player.currentTrack ? <><button className="mini-art-button" onClick={() => player.setIsExpanded(true)} aria-label="Expand player"><Art track={player.currentTrack} className="mini-art" /></button>
            <div className="now-track"><button className="now-title" onClick={() => player.setIsExpanded(true)}>{player.currentTrack.title}</button><span>{player.currentTrack.artist}</span></div>
            <button className={`icon-button player-like ${player.likedIds.includes(player.currentTrack.id) ? "liked" : ""}`} onClick={() => player.toggleLike(player.currentTrack!.id)} aria-label="Like currently playing track"><Heart size={17} fill={player.likedIds.includes(player.currentTrack.id) ? "currentColor" : "none"} /></button></> :
            <div className="empty-now-playing"><span className="empty-cover"><Music2 size={17} /></span><span><strong>Nothing playing yet</strong><small>Pick a track and make a moment.</small></span></div>}
        </div>
        <div className="player-center">
          <div className="transport">
            <button className={`transport-button secondary-control ${player.shuffle ? "active-control" : ""}`} onClick={() => player.setShuffle(!player.shuffle)} aria-label={player.shuffle ? "Turn shuffle off" : "Turn shuffle on"} title="Shuffle"><Shuffle size={17} /></button>
            <button className="transport-button" onClick={player.previousTrack} aria-label="Previous track"><SkipBack size={19} fill="currentColor" /></button>
            <button className="main-play-button" onClick={() => player.currentTrack ? void player.togglePlay() : sections[0]?.tracks[0] && handlePlay(sections[0].tracks[0], sections[0].tracks)} aria-label={player.isPlaying ? "Pause" : "Play"}>
              {player.isLoading ? <LoaderCircle size={19} className="spin" /> : player.isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
            </button>
            <button className="transport-button" onClick={player.nextTrack} aria-label="Next track"><SkipForward size={19} fill="currentColor" /></button>
            <button className={`transport-button secondary-control ${player.repeat !== "off" ? "active-control" : ""}`} onClick={() => player.setRepeat((mode) => mode === "off" ? "all" : mode === "all" ? "one" : "off")} aria-label={repeatLabel[player.repeat]} title={repeatLabel[player.repeat]}>
              {player.repeat === "one" ? <Repeat1 size={17} /> : <Repeat size={17} />}</button>
          </div>
          <div className="progress-row"><span>{formatTime(player.currentTime)}</span><input aria-label="Seek through track" type="range" min="0" max={player.duration || 100} value={Math.min(player.currentTime, player.duration || 100)} onChange={(event) => player.seek(Number(event.target.value))} style={{ "--progress": `${player.duration ? player.currentTime / player.duration * 100 : 0}%` } as CSSProperties} /><span>{formatTime(player.duration)}</span></div>
        </div>
        <div className="player-extras">
          <button className={`icon-button queue-toggle ${player.isQueueOpen ? "active-control" : ""}`} onClick={() => player.setIsQueueOpen(!player.isQueueOpen)} aria-label="Open up next queue" title="Up next"><ListMusic size={19} />{queueTracks.length > 0 && <span className="queue-count">{queueTracks.length}</span>}</button>
          <button className="icon-button expand-toggle" onClick={() => player.setIsExpanded(true)} aria-label="Expand player" title="Expand player"><Maximize2 size={17} /></button>
          <div className="volume-control">
            <button className="icon-button" onClick={player.toggleMute} aria-label={player.isMuted ? "Unmute" : "Mute"} title="Mute (M)">{player.isMuted || player.volume === 0 ? <VolumeX size={18} /> : player.volume < 0.45 ? <Volume1 size={18} /> : <Volume2 size={18} />}</button>
            <input type="range" min="0" max="1" step="0.01" value={player.isMuted ? 0 : player.volume} onChange={(event) => { player.setVolume(Number(event.target.value)); player.setIsMuted(false); }} aria-label="Volume" style={{ "--progress": `${(player.isMuted ? 0 : player.volume) * 100}%` } as CSSProperties} />
          </div>
        </div>
      </div>
      <audio ref={player.audioRef} preload="auto" aria-label="Music preview" />

      {player.isQueueOpen && (
        <aside className="queue-panel" aria-label="Up next queue">
          <div className="panel-heading"><div><span className="section-kicker">YOUR SESSION</span><h2>Up next <span>{queueTracks.length}</span></h2></div><button className="icon-button" onClick={() => player.setIsQueueOpen(false)} aria-label="Close queue"><X size={19} /></button></div>
          {player.currentTrack && <div className="queue-current"><Art track={player.currentTrack} className="queue-art" /><div><span className="queue-label"><AudioLines size={12} /> NOW PLAYING</span><strong>{player.currentTrack.title}</strong><small>{player.currentTrack.artist}</small></div></div>}
          <div className="queue-list">{queueTracks.length ? queueTracks.map((track, index) => <div className="queue-row" key={`${track.id}-${index}`}><button className="queue-row-play" onClick={() => { player.removeFromQueue(track.id); handlePlay(track); }} aria-label={`Play ${track.title}`}><Play size={14} fill="currentColor" /></button><Art track={track} className="queue-art" /><div className="queue-track-info"><strong>{track.title}</strong><small>{track.artist}</small></div><button className="icon-button" onClick={() => player.removeFromQueue(track.id)} aria-label={`Remove ${track.title} from queue`}><X size={15} /></button></div>) : <div className="queue-empty"><ListMusic size={22} /><p>Your queue is looking peaceful.</p><span>Add tracks with the + button.</span></div>}</div>
          <div className="queue-foot"><span>Saved on this device</span><button onClick={() => player.setIsQueueOpen(false)}>Done <Check size={14} /></button></div>
        </aside>
      )}

      {player.isExpanded && (
        <div className="expanded-player" role="dialog" aria-modal="true" aria-label="Now playing">
          <div className="expanded-topbar"><button className="icon-button" onClick={() => player.setIsExpanded(false)} aria-label="Minimize player"><Minimize2 size={19} /></button><span>NOW PLAYING</span><button className="icon-button" onClick={() => { player.setIsExpanded(false); player.setIsQueueOpen(true); }} aria-label="Open queue"><ListMusic size={19} /></button></div>
          {player.currentTrack ? <div className="expanded-content"><div className="expanded-cover-wrap"><Art track={player.currentTrack} className="expanded-cover" /><div className="cover-glow" /></div>
            <div className="expanded-track-info"><div><span className="section-kicker">A MOMENT WITH</span><h1>{player.currentTrack.title}</h1><p>{player.currentTrack.artist} <span>·</span> {player.currentTrack.album}</p></div><button className={`icon-button expanded-like ${player.likedIds.includes(player.currentTrack.id) ? "liked" : ""}`} onClick={() => player.toggleLike(player.currentTrack!.id)} aria-label="Like track"><Heart size={23} fill={player.likedIds.includes(player.currentTrack.id) ? "currentColor" : "none"} /></button></div>
            <div className="expanded-controls">            <div className="expanded-progress"><input type="range" min="0" max={player.duration || 100} value={Math.min(player.currentTime, player.duration || 100)} onChange={(event) => player.seek(Number(event.target.value))} aria-label="Seek through track" style={{ "--progress": `${player.duration ? player.currentTime / player.duration * 100 : 0}%` } as CSSProperties} /><div><span>{formatTime(player.currentTime)}</span><span>{formatTime(player.duration)}</span></div></div>
              <div className="expanded-transport"><button className={`transport-button secondary-control ${player.shuffle ? "active-control" : ""}`} onClick={() => player.setShuffle(!player.shuffle)} aria-label="Toggle shuffle"><Shuffle size={19} /></button><button className="transport-button" onClick={player.previousTrack} aria-label="Previous track"><SkipBack size={22} fill="currentColor" /></button><button className="expanded-play" onClick={() => void player.togglePlay()} aria-label={player.isPlaying ? "Pause" : "Play"}>{player.isPlaying ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}</button><button className="transport-button" onClick={player.nextTrack} aria-label="Next track"><SkipForward size={22} fill="currentColor" /></button><button className={`transport-button secondary-control ${player.repeat !== "off" ? "active-control" : ""}`} onClick={() => player.setRepeat((mode) => mode === "off" ? "all" : mode === "all" ? "one" : "off")} aria-label={repeatLabel[player.repeat]}>{player.repeat === "one" ? <Repeat1 size={19} /> : <Repeat size={19} />}</button></div>
              <div className="expanded-volume"><Volume1 size={16} /><input type="range" min="0" max="1" step="0.01" value={player.isMuted ? 0 : player.volume} onChange={(event) => { player.setVolume(Number(event.target.value)); player.setIsMuted(false); }} aria-label="Volume" style={{ "--progress": `${(player.isMuted ? 0 : player.volume) * 100}%` } as CSSProperties} /><Volume2 size={17} /></div>
            </div>
          </div> : <div className="expanded-empty"><Disc3 size={50} /><h2>Start with a sound.</h2><p>Choose any track to make it yours.</p><button className="hero-button" onClick={() => player.setIsExpanded(false)}>Explore music</button></div>}
        </div>
      )}
    </div>
  );
}

export default App;
