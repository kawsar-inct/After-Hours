export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  artwork: string;
  previewUrl: string;
  genre: string;
  releaseDate: string;
  durationMs: number;
}

export type RepeatMode = "off" | "all" | "one";

export type CatalogSection = {
  title: string;
  subtitle: string;
  tracks: Track[];
};
