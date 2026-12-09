import type { CatalogSection, Track } from "../types/music";

const API_URL = import.meta.env.VITE_MUSIC_API_URL || "https://itunes.apple.com/search";
const LOOKUP_URL = API_URL.replace(/\/search(?:\?.*)?$/, "/lookup");

interface ItunesTrack {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  primaryGenreName?: string;
  releaseDate?: string;
  trackTimeMillis?: number;
}

interface ItunesResponse {
  results?: ItunesTrack[];
}

function mapTrack(track: ItunesTrack): Track | null {
  if (!track.trackId || !track.trackName || !track.previewUrl || !track.artworkUrl100) {
    return null;
  }

  return {
    id: String(track.trackId),
    title: track.trackName,
    artist: track.artistName || "Unknown artist",
    album: track.collectionName || "Single",
    artwork: track.artworkUrl100.replace("100x100bb", "600x600bb"),
    previewUrl: track.previewUrl,
    genre: track.primaryGenreName || "Music",
    releaseDate: track.releaseDate || "",
    durationMs: track.trackTimeMillis || 0,
  };
}

async function requestTracks(params: URLSearchParams, signal?: AbortSignal): Promise<Track[]> {
  const separator = API_URL.includes("?") ? "&" : "?";
  const response = await fetch(`${API_URL}${separator}${params.toString()}`, { signal });
  if (!response.ok) {
    throw new Error(`The music catalog returned an error (${response.status}). Please try again.`);
  }
  const result = (await response.json()) as ItunesResponse;
  return (result.results || []).map(mapTrack).filter((track): track is Track => track !== null);
}

export async function searchTracks(query: string, signal?: AbortSignal): Promise<Track[]> {
  const params = new URLSearchParams({
    term: query.trim(),
    media: "music",
    entity: "song",
    limit: "30",
  });
  return requestTracks(params, signal);
}

export async function getTrack(id: string, signal?: AbortSignal): Promise<Track | null> {
  const params = new URLSearchParams({ id, entity: "song" });
  const response = await fetch(`${LOOKUP_URL}?${params.toString()}`, { signal });
  if (!response.ok) {
    throw new Error(`The music catalog returned an error (${response.status}). Please try again.`);
  }
  const result = (await response.json()) as ItunesResponse;
  const tracks = (result.results || []).map(mapTrack).filter((track): track is Track => track !== null);
  return tracks[0] || null;
}

export async function getTracksByIds(ids: string[], signal?: AbortSignal): Promise<Track[]> {
  if (!ids.length) return [];
  const params = new URLSearchParams({ id: ids.join(","), entity: "song" });
  const response = await fetch(`${LOOKUP_URL}?${params.toString()}`, { signal });
  if (!response.ok) {
    throw new Error(`The music catalog returned an error (${response.status}). Please try again.`);
  }
  const result = (await response.json()) as ItunesResponse;
  return (result.results || []).map(mapTrack).filter((track): track is Track => track !== null);
}

const DISCOVERY = [
  { title: "Trending right now", subtitle: "The tracks finding their way everywhere", query: "today hits" },
  { title: "Freshly picked", subtitle: "New sounds, just for you", query: "new music" },
  { title: "Late night energy", subtitle: "A little mood for the after hours", query: "alternative r&b" },
];

export async function getDiscovery(signal?: AbortSignal): Promise<CatalogSection[]> {
  return Promise.all(
    DISCOVERY.map(async ({ title, subtitle, query }) => ({
      title,
      subtitle,
      tracks: await searchTracks(query, signal),
    })),
  );
}
