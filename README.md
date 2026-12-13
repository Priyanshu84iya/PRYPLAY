# PRYPLAY

A responsive movie and TV discovery app powered by TMDB, with playback embedded from Vidrift and CineSRC.

## Run locally

1. Install Node.js 18 or newer.
2. Install dependencies with `npm install`.
3. Start the development server with `npm run dev`.
4. Copy `.env.example` to `.env` and add your TMDB v3 API key as `VITE_TMDB_API_KEY=your_key_here`. For AniList OAuth, configure the server-only variables described below.
5. Restart the Vite server and open its local URL.

Create a free TMDB account and request an API key from [TMDB API settings](https://www.themoviedb.org/settings/api). `.env` is gitignored. Vite exposes `VITE_` variables in the browser bundle, so this API key is a public client-side credential, not a server-side secret. Do not use a privileged or otherwise sensitive credential here. You can also enter a key in the app settings, where it is stored in this browser's local storage.

## Features

- Live trending, popular movie, popular TV and genre data from TMDB
- Dedicated Genres catalog with cinematic artwork and movie/TV results filters, sorting and Load More
- Search across movies and TV, detailed pages, ratings, genres, cast and trailers
- Rich movie and TV detail pages with certifications, scores, credits, cast profiles, reviews, and image galleries; dedicated TV season and episode detail pages with episode navigation and playback
- TV season and episode selection
- Random popular-movie suggestions from TMDB
- Personalized homepage shelves with TMDB-backed discovery, refresh-shuffled ordering and persistent pinned sections
- Continue Watching shortcuts for recently launched titles and the last selected TV episode
- CineSRC as the default movie and TV player, with Vidrift available as Server 2
- Ashna AI assistant widget embedded from the site header
- Installable PWA with a browser-aware install option and offline app shell
- Persistent dark and light appearance modes
- Responsive layout, loading states, API error feedback and mobile navigation

Playback defaults to CineSRC as Server 1, with Vidrift available as Server 2. PRYPLAY does not host video content; playback is supplied by third-party providers and depends on their availability and terms.
Continue Watching remembers the title and selected episode when playback is launched. The embedded player does not expose its playback position to PRYPLAY, so the app does not display or store a watch-progress percentage.

PRYPLAY is a Vite frontend with a small Vercel function for relaying TMDB API requests. It does not bundle AdGuard filter lists or provide a website-managed ad blocker for CineSRC, Vidrift, or the rest of the site. Browser pages cannot reliably filter requests made inside cross-origin player frames; Vidrift's [official documentation](https://vidrift.net/docs) notes that public embeds carry an ad. For browser-level filtering, install the [official AdGuard browser extension](https://adguard.com/en/adguard-browser-extension/overview.html) and enable its Base and Tracking Protection filters. System or network-level AdGuard DNS is another option. These tools run outside PRYPLAY, may affect provider playback, and cannot guarantee that every ad is removed.

On Vercel, TMDB API requests are relayed through the same-origin `/api/tmdb` function, reducing failures when a visitor's network cannot resolve or reach TMDB's API host. Local development continues to call TMDB directly. The TMDB key remains a public client-side credential and is sent to the Vercel function in a request header. This relay cannot fix outages or DNS filtering affecting the website's own Vercel domain, and TMDB images still load directly from TMDB's image CDN.

The page's Content Security Policy allows Vidrift, CineSRC, and YouTube's privacy-enhanced embed origin for frames, plus Ashna AI for the assistant widget's frame and connections. CineSRC is Server 1 and is sandboxed without pop-up or top-level navigation permissions, while retaining scripts, forms, fullscreen, picture-in-picture, presentation, and playback; it receives no referrer from PRYPLAY. That sandbox restricts pop-ups and top-level redirects, but cannot stop a frame from navigating itself or filter ads or trackers rendered or loaded inside CineSRC. Vidrift is Server 2; its documentation says not to sandbox its iframe because playback requires it, and its public embed includes an ad. PRYPLAY therefore cannot safely apply the same popup restrictions to Vidrift. The cross-origin policy prevents PRYPLAY from inspecting player documents or controlling their internal `window.open()` calls. Neither server is guaranteed to be ad-free.

## Search engine indexing

The site publishes its canonical URL, social preview metadata, and `WebSite` structured data in `index.html`; `public/robots.txt` points crawlers to `public/sitemap.xml`. The sitemap lists the canonical homepage because PRYPLAY uses hash-based routes. These technical SEO signals help crawlers identify the site but cannot guarantee rankings. Verify the domain with Google Search Console and Bing Webmaster Tools, then submit the sitemap.

## AniList OAuth

The AniList authorization-code flow runs through the Vercel serverless function at `/api/anilist`. Set `ANILIST_CLIENT_ID=59983`, `ANILIST_CLIENT_SECRET`, and `ANILIST_REDIRECT_URI=https://pryplay.vercel.app/` in Vercel's server-side environment settings. Never prefix the client secret with `VITE_` or expose it in frontend code. The `.env.example` file documents the variable names; keep any real local secret in the ignored `.env` file.

Start account authorization by visiting `/api/anilist/auth`. The website completes the callback at the registered root redirect URL, then stores the token in an HttpOnly, SameSite cookie scoped to `/api/anilist`; the token is not returned to frontend JavaScript. `GET /api/anilist/me` returns the authenticated AniList profile, and same-origin `POST /api/anilist/graphql` requests can read or update AniList lists. `POST /api/anilist/logout` clears the local session. AniList tokens last one year and do not support refresh tokens, so users must authorize again after expiration. No AniList interface existed in this project, so these changes add backend authentication/API support without adding new UI.

## Ashna AI widget

The Ashna AI assistant is embedded from `https://app.ashna.ai`; the site's Content Security Policy allows that host for the widget frame and connections. The embed token is origin-restricted and must authorize the exact website origin. The supplied token authorizes `https://pryplay.vercel.app`, so the widget will be blocked on local development origins. To test locally, add both `http://localhost:5173` and `http://127.0.0.1:5173` to the agent's allowed origins in Ashna, issue a new embed token, and update the `data-token` value in the widget script in `index.html`. If the site uses a different production domain, that exact origin must also be authorized and the updated token deployed.

## Install PRYPLAY

PRYPLAY includes a web app manifest, app icons, and a service worker for installability and offline loading of the app shell. Visitors see an install option; browsers that support native PWA installation show their install prompt after the visitor selects Install. On iOS and other browsers without that prompt, the option provides the browser-specific Add to Home Screen instructions. Install prompts require HTTPS in production; localhost is treated as secure for development.
