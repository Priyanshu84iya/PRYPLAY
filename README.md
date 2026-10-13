# PRYPLAY

A responsive movie and TV discovery app powered by TMDB, with playback embedded from CineSRC.

## Run locally

1. Install Node.js 18 or newer.
2. Install dependencies with `npm install`.
3. Start the development server with `npm run dev`.
4. Copy `.env.example` to `.env` and add your TMDB v3 API key as `VITE_TMDB_API_KEY=your_key_here`.
5. Restart the Vite server and open its local URL.

Create a free TMDB account and request an API key from [TMDB API settings](https://www.themoviedb.org/settings/api). `.env` is gitignored. Vite exposes `VITE_` variables in the browser bundle, so this API key is a public client-side credential, not a server-side secret. Do not use a privileged or otherwise sensitive credential here. You can also enter a key in the app settings, where it is stored in this browser's local storage.

## Features

- Live trending, popular movie, popular TV and genre data from TMDB
- Dedicated Genres catalog with cinematic artwork and movie/TV results filters, sorting and Load More
- Search across movies and TV, detailed pages, ratings, genres, cast and trailers
- TV season and episode selection
- Random popular-movie suggestions from TMDB
- Personalized homepage shelves with TMDB-backed discovery, refresh-shuffled ordering and persistent pinned sections
- Continue Watching shortcuts for recently launched titles and the last selected TV episode
- CineSRC embed player routes using the actual TMDB title ID
- Responsive layout, loading states, API error feedback and mobile navigation

Video playback is supplied by CineSRC and subject to its availability and terms. PRYPLAY does not host video content.
Continue Watching remembers the title and selected episode when playback is launched. The embedded player does not expose its playback position to PRYPLAY, so the app does not display or store a watch-progress percentage.

The page's Content Security Policy allowlists CineSRC and YouTube's privacy-enhanced embed origin for frames. The CineSRC iframe is sandboxed to disallow pop-ups and top-level redirects while retaining script, form, fullscreen, picture-in-picture, presentation, and playback support. It receives no referrer from PRYPLAY. Because it is cross-origin, PRYPLAY cannot inspect or filter ads and trackers loaded inside the provider's frame; browser extensions or network-level filtering may provide additional protection.
