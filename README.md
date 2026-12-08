# AKacastra

A responsive movie and series discovery website with real metadata and posters from the public, keyless [Cinemeta](https://github.com/Stremio/stremio-addons) Stremio metadata service. The UI never supplies streams or claims that a title is playable by default.

## Run locally

Requires Node.js 20+ (for built-in fetch and AbortSignal.timeout).

```sh
npm install
npm run dev
```

The `/api/*` backend endpoints are Vercel serverless functions. To run the complete app locally with those functions, install the Vercel CLI and use `vercel dev`; Vite alone serves the front end but does not execute the API routes.

## Deployment

Deploy the repository to Vercel. The `api/catalog.js` and `api/meta.js` serverless functions proxy Cinemeta requests, validate request parameters, cache responses, and return clear errors. No API key or secrets are needed. Build command: `npm run build`; output directory: `dist`.

The metadata and poster catalog is supplied by Cinemeta and may change or be temporarily unavailable. Search is backed by the provider's catalog search, not fabricated local sample data. Release coverage and catalog ordering are provider-dependent; "New to the catalog" is a release-year sort of the fetched popular catalog, not a claim to enumerate every release from 1928–2026.

## Video playback and rights

No VidSrc, unverified stream, or third-party movie stream is integrated. The player accepts optional HTTPS video and WebVTT subtitle URLs supplied by the user, and relies on browser-native playback support. Only use sources you own or are licensed/authorized to access. Cinemeta `videos` metadata is used for TV episode labels/season selection when available; the site does not provide episode streams.

Favorites, playback progress, settings, and preferences are stored locally in the browser. The continue-watching list is device-local and can be cleared by removing site storage.
