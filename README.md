# afterhours

A no-account music discovery and preview player. Visitors can search, browse curated moods, play tracks, build a local queue, and save liked tracks without creating an account.

## Run locally

```sh
npm install
npm run dev
```

Create a production build with `npm run build`; preview it with `npm run preview`.

## Architecture

- `src/services/musicCatalog.ts` isolates catalog search and lookup from the UI.
- `src/hooks/useAudioPlayer.ts` owns the audio element, transport, Media Session integration, and device-local session state.
- `src/App.tsx` composes discovery, search, likes, the persistent player, and the queue.
- `src/types/music.ts` defines the catalog and player data contracts.

The catalog defaults to Apple's public iTunes Search API. Copy `.env.example` to `.env.local` to override `VITE_MUSIC_API_URL`. A replacement catalog should provide compatible search and lookup responses, or the service module can be adapted without changing the player UI.

**Audio availability:** iTunes supplies short track previews, not full-length streams. Preview availability varies by track and region. A production service offering full tracks needs a licensed catalog and its corresponding API/CDN implementation; no provider credentials are required by this app.

Likes, queue contents, volume, shuffle/repeat preferences, and recent searches are stored in the visitor's browser `localStorage`. Nothing is synchronized to a server or tied to an account.

## Deployment

This is a static Vite application and can be deployed to any static hosting provider. Configure any `VITE_*` values at build time. The configured catalog endpoint must allow browser requests from the deployed origin (CORS).
