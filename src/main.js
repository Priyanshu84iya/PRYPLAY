import { inject } from "@vercel/analytics";

inject({ mode: import.meta.env.PROD ? "production" : "development" });

const API_ROOT = import.meta.env.PROD ? "/api/tmdb" : "https://api.themoviedb.org/3";
const IMAGE_ROOT = "https://image.tmdb.org/t/p/";
const ANILIST_API_URL = "https://graphql.anilist.co";
const VIDRIFT_ORIGIN = "https://embed.vidrift.net";
const PRYPLAY_LOGO_URL = "https://pryplay.vercel.app/android-chrome-512x512.png";
const STORAGE_KEY = "pryplay.tmdb-api-key";
const PLAYBACK_HISTORY_KEY = "pryplay.playback-history";
const PINNED_HOME_SECTIONS_KEY = "pryplay.pinned-home-sections";
const WEBSITE_PREFERENCES_KEY = "pryplay.website-preferences";
const WATCHLIST_KEY = "pryplay.watchlist";
const FAVORITES_KEY = "pryplay.favorites";
const ANIME_PLAYBACK_HISTORY_KEY = "pryplay.anime-playback-history";
const ANIME_WATCHLIST_KEY = "pryplay.anime-watchlist";
const ANIME_FAVORITES_KEY = "pryplay.anime-favorites";
const ANIME_PLAY_EVENTS_KEY = "pryplay.anime-play-events";
const ANIME_CACHE_PREFIX = "pryplay.anime-cache.";
const ANIME_CACHE_FRESH_MS = 2 * 60 * 1000;
const ANIME_CACHE_MAX_CHARS = 200000;
const ANIME_CACHE_MAX_ENTRIES = 12;
const ENV_API_KEY = import.meta.env.VITE_TMDB_API_KEY?.trim() || "";
const page = document.querySelector("#page-content");
const modalRoot = document.querySelector("#modal-root");
const toastRoot = document.querySelector("#toast-root");
const searchInput = document.querySelector("#search-input");
const searchForm = document.querySelector("#search-form");
const searchToggle = document.querySelector("#search-toggle");
const themeToggle = document.querySelector("#theme-toggle");
const animeModeToggle = document.querySelector("#anime-mode-toggle");
const searchShell = document.querySelector("#search-shell");
const searchSuggestions = document.querySelector("#search-suggestions");
const header = document.querySelector("#site-header");
const splashScreen = document.querySelector("#splash-screen");
let apiKey = ENV_API_KEY || localStorage.getItem(STORAGE_KEY) || "";
let heroItems = [];
let heroIndex = 0;
let heroTimer = 0;
let heroPaused = false;
let heroTransitionToken = 0;
let episodeRequestToken = 0;
let watchEpisodeRequestToken = 0;
let activePlayerServer = 1;
let searchDebounceTimer = 0;
let searchRequestController = null;
let searchSuggestionItems = [];
let activeSearchSuggestion = -1;
let toastTimer;
let offlineAnimeNoticeShown = false;
let deferredInstallPrompt = null;
let downloadAnnouncementDismissed = false;
let homeShuffleOrder = null;
let activeHomeRows = [];
let animeMode = false;
let animeAccount = null;
let animeReviews = [];
const titleDetailsCache = new Map();
const seasonDetailsCache = new Map();
const animeDetailsCache = new Map();
const defaultPreferences = { theme: "dark", heroAutoplay: true, language: "en-US", contentType: "all" };
const FOOTER_CONTACT_EMAIL = "pryavo@gmail.com";
const ANIME_CATEGORIES = [
  { slug: "action", name: "Action", genre: "Action" },
  { slug: "romance", name: "Romance", genre: "Romance" },
  { slug: "isekai", name: "Isekai", tag: "Isekai" },
  { slug: "shonen", name: "Shonen", tag: "Shounen" },
  { slug: "adventure", name: "Adventure", genre: "Adventure" },
  { slug: "fantasy", name: "Fantasy", genre: "Fantasy" },
  { slug: "comedy", name: "Comedy", genre: "Comedy" },
  { slug: "horror", name: "Horror", genre: "Horror" },
  { slug: "slice-of-life", name: "Slice of Life", genre: "Slice of Life" },
  { slug: "drama", name: "Drama", genre: "Drama" },
  { slug: "mystery", name: "Mystery", genre: "Mystery" },
  { slug: "science-fiction", name: "Science Fiction", genre: "Sci-Fi" },
  { slug: "supernatural", name: "Supernatural", genre: "Supernatural" },
  { slug: "sports", name: "Sports", genre: "Sports" },
  { slug: "seinen", name: "Seinen", tag: "Seinen" },
  { slug: "shoujo", name: "Shoujo", tag: "Shoujo" }
];
const INFORMATION_PAGES = {
  "/about": {
    eyebrow: "ABOUT PRYPLAY",
    title: "Discover. Explore. Experience.",
    intro: "PRYPLAY is an independently developed entertainment discovery project built to help people explore films, television, and anime.",
    sections: [
      { title: "An independent project", body: "<p>PRYPLAY is not affiliated with or endorsed by TMDB, AniList, or any streaming provider. Its website, interface, and app features are developed independently.</p>" },
      { title: "Discovery, not a content library", body: "<p>The site presents movie, television, and anime information using third-party metadata services. Playback, when available, is provided through third-party embedded players. PRYPLAY does not claim ownership of, or a licence to, third-party films, shows, images, or streams.</p>" },
      { title: "A project in progress", body: "<p>Availability and features can change as external services change. For details about integrations, data, or rights concerns, see <a href=\"#/project-information\">Project Information</a>, <a href=\"#/attribution\">Third-Party Attribution</a>, and our <a href=\"#/contact\">contact page</a>.</p>" }
    ]
  },
  "/project-information": {
    eyebrow: "PROJECT INFORMATION",
    title: "How PRYPLAY works",
    intro: "A concise guide to the independently developed website and the external services it connects to.",
    sections: [
      { title: "The website", body: "<p>PRYPLAY is a browser-based movie, TV, and anime discovery interface. It includes search, title details, collections, trailers, and locally saved favorites, watch-later items, preferences, and playback history.</p>" },
      { title: "Metadata and accounts", body: "<p>Movie and television metadata is requested from TMDB. Anime Mode presents public anime metadata from AniList. The project also includes optional server-side AniList account endpoints; neither integration is operated by PRYPLAY, and each service has its own terms.</p>" },
      { title: "Embedded playback", body: "<p>The player area embeds third-party services (currently CineSRC and Vidrift). Their content, player code, availability, advertising, and data practices are controlled by those providers. An embedded player is not evidence that PRYPLAY owns, hosts, licenses, or has verified authorization for the material it presents.</p>" },
      { title: "Independent operation", body: "<p>PRYPLAY is not a service of, partner of, or endorsed by TMDB, AniList, CineSRC, Vidrift, or another streaming provider. See <a href=\"#/attribution\">Third-Party Attribution</a> for names and required notices.</p>" }
    ]
  },
  "/acknowledgements": {
    eyebrow: "ACKNOWLEDGEMENTS",
    title: "Built with independent services",
    intro: "We acknowledge the services and projects that PRYPLAY connects to. Their names and marks belong to their respective owners.",
    sections: [
      { title: "TMDB", body: "<p>Movie and television metadata and images are supplied through TMDB and its API. PRYPLAY is not endorsed, certified, or otherwise approved by TMDB. The official attribution and logo are shown on our <a href=\"#/attribution\">Third-Party Attribution</a> page.</p>" },
      { title: "AniList", body: "<p>Anime Mode uses AniList's public GraphQL API for anime discovery and details. The project also includes optional server-side AniList OAuth/API support. AniList and its API are operated independently by AniList.</p>" },
      { title: "Other services", body: "<p>PRYPLAY also uses Vercel for hosting and analytics, Google Fonts, the Ashna AI assistant widget, YouTube's privacy-enhanced embed for trailers, and third-party embedded player services including CineSRC and Vidrift. Their services are governed by their own terms and privacy practices.</p>" }
    ]
  },
  "/terms": {
    eyebrow: "LEGAL",
    title: "Terms of Use",
    intro: "These terms describe the basic conditions for using the PRYPLAY website. They do not replace the terms of third-party services.",
    sections: [
      { title: "Using PRYPLAY", body: "<p>You may use the website for lawful personal discovery and browsing. Do not misuse the site, interfere with its operation, attempt unauthorized access, or use it in a way that violates another person's rights or applicable law.</p>" },
      { title: "Third-party services and material", body: "<p>Metadata, images, trailers, authentication, and embedded playback may depend on external providers. Those providers control their own services and terms. PRYPLAY does not represent that third-party material is available, accurate, authorized, or suitable for every viewer. You are responsible for considering the applicable provider terms and the laws that apply to you.</p><p>PRYPLAY does not claim to own, license, host, or have authorization for third-party video content merely because it appears in an external player.</p>" },
      { title: "Availability and changes", body: "<p>The site and its integrations are provided as available and may change or become unavailable, including when a third-party service changes or stops responding. No particular feature or external service is promised to remain available.</p>" },
      { title: "Questions", body: `<p>For questions about these terms, contact <a href="mailto:${FOOTER_CONTACT_EMAIL}?subject=PRYPLAY%20terms%20question">${FOOTER_CONTACT_EMAIL}</a>.</p>` }
    ]
  },
  "/privacy": {
    eyebrow: "LEGAL",
    title: "Privacy Policy",
    intro: "This notice describes the data handling reflected in PRYPLAY's current website and integrations. External providers have their own practices, which PRYPLAY does not control.",
    sections: [
      { title: "Information stored in your browser", body: "<p>PRYPLAY uses browser local storage for the TMDB API key you enter, appearance and browsing preferences, pinned homepage sections, favorites, watch-later items, and movie, TV, and anime playback history. These values are stored on that browser and are used to provide the corresponding features; they are not the same as cookies. Clearing site data removes them. The TMDB key is sent to TMDB directly during local development, and to PRYPLAY's same-origin API relay, which forwards requests to TMDB, on the deployed site.</p>" },
      { title: "AniList authentication cookies", body: "<p>If AniList authorization is initiated through the project's API, the server sets a state cookie that expires after 10 minutes and an access-token cookie whose lifetime follows AniList's response, capped at one year. Both are scoped to <code>/api/anilist</code>, HttpOnly, and SameSite=Lax; they use Secure in production. The token is kept in the cookie rather than returned to frontend JavaScript. Authenticated GraphQL requests made through the API are forwarded by PRYPLAY's server to AniList. Anime Mode uses public catalog data and does not require an AniList account.</p>" },
      { title: "Analytics and hosting", body: "<p>The site initializes Vercel Analytics for usage measurement and is hosted on Vercel. Vercel may process technical and usage information when serving the site and analytics. Consult <a href=\"https://vercel.com/legal/privacy-policy\" target=\"_blank\" rel=\"noopener noreferrer\">Vercel's privacy notice</a> for details about its processing and retention.</p>" },
      { title: "External services", body: "<p>When features are used, the browser or PRYPLAY's server may send requests to TMDB (including its image service), AniList, Google Fonts, YouTube's privacy-enhanced trailer player, the Ashna AI widget, or embedded players such as CineSRC and Vidrift. Loading an external integration can disclose request and device/network information to that provider; embedded providers may use their own storage or cookies. PRYPLAY does not control their collection, retention, or use. Review the relevant provider's privacy information before using those features.</p>" },
      { title: "Cookies and your choices", body: "<p>PRYPLAY does not currently offer a site-wide cookie consent banner or cookie preference panel. The AniList authentication cookies described above are used only for that flow; external embeds and services may use their own storage. You can manage local storage and cookies through your browser, though disabling them may prevent saved preferences or authentication from working.</p>" },
      { title: "Privacy requests", body: `<p>For a privacy question or request, email <a href="mailto:${FOOTER_CONTACT_EMAIL}?subject=PRYPLAY%20privacy%20request">${FOOTER_CONTACT_EMAIL}</a>. Include enough detail to identify the relevant browser data or account session, but do not email passwords, API keys, or other sensitive credentials. See <a href="#/privacy-requests">Privacy Requests</a>.</p>` }
    ]
  },
  "/copyright": {
    eyebrow: "LEGAL",
    title: "Copyright Policy",
    intro: "PRYPLAY respects intellectual-property concerns and provides a direct way to report material associated with its pages.",
    sections: [
      { title: "Ownership and third-party services", body: "<p>PRYPLAY's independently developed website and interface are distinct from third-party metadata, artwork, trailers, and embedded player content. Rights to third-party works remain with their respective owners or licensors. The presence of a title, link, or embed does not establish that PRYPLAY owns, licenses, hosts, or has verified authorization for that work.</p>" },
      { title: "How to raise a concern", body: `<p>If you believe a PRYPLAY page or an integration it presents infringes your rights, send the details described on our <a href="#/dmca">DMCA / Copyright Complaints</a> page to <a href="mailto:${FOOTER_CONTACT_EMAIL}?subject=Copyright%20complaint">${FOOTER_CONTACT_EMAIL}</a>. We will review the report and consider steps within PRYPLAY's control. For material hosted or controlled by another provider, you may also need to contact that provider directly.</p>` },
      { title: "No legal status implied", body: "<p>This policy explains a contact process; it does not claim that PRYPLAY qualifies for any statutory safe harbor, is compliant with every notice-and-takedown regime, or can remove material from a third-party service.</p>" }
    ]
  },
  "/legal-disclaimer": {
    eyebrow: "LEGAL",
    title: "Legal Disclaimer",
    intro: "PRYPLAY provides an entertainment discovery interface and information from independent third parties.",
    sections: [
      { title: "Information and availability", body: "<p>Metadata, ratings, images, schedules, and descriptions may be incomplete, delayed, or inaccurate. External links, APIs, and embedded players may change or become unavailable without notice. PRYPLAY does not guarantee their accuracy, availability, safety, or suitability.</p>" },
      { title: "Third-party material", body: `<p>External services and embedded content are provided and controlled by their respective providers. PRYPLAY's integration does not itself establish ownership, licensing, or authorization. See <a href="#/attribution">Third-Party Attribution</a> and the <a href="#/copyright">Copyright Policy</a>.</p>` },
      { title: "Not legal advice", body: "<p>Nothing on this site or in these policies is legal advice or a determination of anyone's rights. If you need legal advice about a specific situation, consult a qualified professional in the relevant jurisdiction.</p>" }
    ]
  },
  "/educational-disclaimer": {
    eyebrow: "INFORMATION",
    title: "Educational Disclaimer",
    intro: "PRYPLAY describes itself as an independent educational project. That description does not grant permission to use copyrighted material.",
    sections: [
      { title: "Educational purpose is not a licence", body: "<p>Calling a project educational, personal, or non-commercial does not automatically make copying, displaying, embedding, or distributing copyrighted works lawful. Exceptions and permissions depend on the material, use, jurisdiction, and circumstances.</p>" },
      { title: "Third-party rights still apply", body: "<p>Rights in films, television programs, artwork, metadata, and other material remain with their respective owners or licensors. PRYPLAY does not claim ownership of or authorization for third-party video content. Users and providers remain responsible for their own conduct and permissions.</p>" },
      { title: "Report a concern", body: "<p>If you are a rights holder or authorized representative, use the process on our <a href=\"#/dmca\">DMCA / Copyright Complaints</a> page. This is a reporting channel, not a promise of any particular legal outcome.</p>" }
    ]
  },
  "/attribution": {
    eyebrow: "INFORMATION",
    title: "Third-Party Attribution",
    intro: "PRYPLAY is independently developed. The following services retain ownership of their names, marks, APIs, and content.",
    sections: [
      { title: "TMDB", body: `<div class="tmdb-attribution"><a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer" aria-label="TMDB website"><img src="/tmdb-logo.svg" alt="TMDB" width="56" height="56" loading="lazy"></a><p>This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.</p></div><p>Movie and television metadata and imagery may be supplied by TMDB. See <a href="https://www.themoviedb.org/api-terms-of-use" target="_blank" rel="noopener noreferrer">TMDB's API Terms of Use</a>.</p>` },
      { title: "AniList", body: "<p>AniList is an independent anime and manga information service used by Anime Mode for public anime metadata. The project also contains optional AniList OAuth/API support. <a href=\"https://anilist.co/\" target=\"_blank\" rel=\"noopener noreferrer\">Visit AniList</a> and review the <a href=\"https://anilist.gitbook.io/anilist-apiv2-docs/docs/guide/terms-of-use\" target=\"_blank\" rel=\"noopener noreferrer\">AniList API Terms of Use</a>.</p>" },
      { title: "Other external services", body: "<p>PRYPLAY may connect to YouTube for trailers, Google Fonts for typography, Vercel for hosting and analytics, Ashna AI for its assistant widget, and third-party embedded players including CineSRC and Vidrift. These services are independently operated. Their appearance here is not an endorsement, partnership, or guarantee of their content or practices.</p>" }
    ]
  },
  "/dmca": {
    eyebrow: "INFORMATION",
    title: "DMCA / Copyright Complaints",
    intro: "Rights holders and authorized representatives can report a copyright concern associated with a PRYPLAY page by email.",
    sections: [
      { title: "How to submit a report", body: `<p>Email <a href="mailto:${FOOTER_CONTACT_EMAIL}?subject=Copyright%20complaint">${FOOTER_CONTACT_EMAIL}</a> with the subject “Copyright complaint” and include:</p><ul><li>Your name and a reply email address.</li><li>A description of the copyrighted work you believe is affected.</li><li>The exact PRYPLAY page URL and, if possible, the specific title, link, image, or embedded player at issue.</li><li>A brief explanation of your relationship to the rights holder and why you believe the use is unauthorized.</li><li>Any relevant provider or source information, if the concern is about an external player.</li><li>A statement that the information you provide is accurate to the best of your knowledge and that you are the rights holder or authorized to act for them, if applicable.</li></ul><p>Please do not send passwords, API keys, or unnecessary sensitive identity documents. If more information is needed, we will reply to the address you provide.</p>` },
      { title: "What happens next", body: "<p>We will review reports and consider appropriate steps within PRYPLAY's control, which may include changing or removing a link or embed from a PRYPLAY page. We may ask for clarification or direct you to the third-party provider that controls the material. We cannot remove content from a provider's systems.</p><p>This email process is not a representation that PRYPLAY complies with a particular statutory notice procedure, qualifies for legal immunity or safe harbor, or accepts the legal sufficiency of any notice. A report is assessed on its circumstances; no specific outcome or response time is promised.</p>" }
    ]
  },
  "/contact": {
    eyebrow: "CONTACT",
    title: "General Enquiries",
    intro: "For questions about PRYPLAY's website, features, or project information, email our contact address.",
    sections: [
      { title: "Write to us", body: `<p><a class="info-action-link" href="mailto:${FOOTER_CONTACT_EMAIL}?subject=PRYPLAY%20general%20enquiry">${FOOTER_CONTACT_EMAIL}</a></p><p>Please describe the page or feature you are asking about. Do not include passwords, API keys, or other confidential account credentials.</p>` },
      { title: "Choose the right contact", body: "<p>For personal-data questions, use <a href=\"#/privacy-requests\">Privacy Requests</a>. For rights concerns, use <a href=\"#/copyright-complaints\">Copyright Complaints</a> or see the <a href=\"#/dmca\">complaint process</a>.</p>" }
    ]
  },
  "/privacy-requests": {
    eyebrow: "CONTACT",
    title: "Privacy Requests",
    intro: "Use this contact for questions about personal information associated with PRYPLAY's own website and integrations.",
    sections: [
      { title: "Send a request", body: `<p>Email <a class="info-action-link" href="mailto:${FOOTER_CONTACT_EMAIL}?subject=PRYPLAY%20privacy%20request">${FOOTER_CONTACT_EMAIL}</a> with “Privacy request” in the subject. Describe the request and, where possible, the relevant browser, approximate date, or AniList session so we can understand what you mean.</p><p>Do not send passwords, API keys, authentication tokens, or identity documents by ordinary email. PRYPLAY does not control records or processing on TMDB, AniList, or embedded player services; requests about those providers' systems may need to be sent to them directly.</p>` },
      { title: "Browser-stored information", body: "<p>Favorites, watch-later items, preferences, pinned sections, playback history, and an entered TMDB API key are stored in your browser's local storage. You can remove those values by clearing PRYPLAY's site data in your browser. AniList authentication uses server-set cookies scoped to <code>/api/anilist</code>; see the <a href=\"#/privacy\">Privacy Policy</a> for details.</p>" }
    ]
  },
  "/copyright-complaints": {
    eyebrow: "CONTACT",
    title: "Copyright Complaints",
    intro: "A direct contact page for rights holders and authorized representatives who want to report a copyright concern.",
    sections: [
      { title: "Submit a complaint", body: `<p>Email <a class="info-action-link" href="mailto:${FOOTER_CONTACT_EMAIL}?subject=Copyright%20complaint">${FOOTER_CONTACT_EMAIL}</a> with “Copyright complaint” in the subject. Please identify the work, the relevant PRYPLAY page and specific material, your authority to report it, and why you believe it is unauthorized. Include an accurate reply address and any relevant source/provider information.</p><p>For the full checklist and what to expect, read <a href=\"#/dmca\">DMCA / Copyright Complaints</a>. Do not send passwords, API keys, or unnecessary sensitive identity documents.</p>` },
      { title: "Limits of this contact", body: "<p>PRYPLAY can review and address links or embeds on its own pages, but does not control the independent provider's player or servers. This process does not assert DMCA compliance, legal immunity, or that a third-party provider will remove content.</p>" }
    ]
  }
};

const icon = (name) => {
  const paths = {
    play: '<path d="m8 5 11 7-11 7z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
    close: '<path d="m18 6-12 12M6 6l12 12"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    pin: '<path d="M16 3l5 5-4 1-4 4-1 5-2-2-5 5-1-1 5-5-2-2 5-1 4-4z"/>'
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || ""}</svg>`;
};

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function imageUrl(path, size = "w500") {
  if (!path) return "";
  return /^https?:\/\//i.test(path) ? path : `${IMAGE_ROOT}${size}${path}`;
}

function responsiveImageAttrs(path, sizes, candidates = ["w185", "w342", "w500"]) {
  const src = candidates.includes("w342") ? "w342" : candidates[0];
  const srcset = candidates
    .map((size) => `${escapeHtml(imageUrl(path, size))} ${Number(size.slice(1))}w`)
    .join(", ");
  return `src="${escapeHtml(imageUrl(path, src))}" srcset="${srcset}" sizes="${sizes}"`;
}

function titleOf(item) {
  return item.title || item.name || "Untitled";
}

function yearOf(item) {
  const date = item.release_date || item.first_air_date;
  return date ? date.slice(0, 4) : "";
}

function isComingSoon(item, mediaType = item.media_type || "movie") {
  if (mediaType === "tv") return false;
  const releaseDate = item.release_date;
  if (releaseDate) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const releaseTime = new Date(`${releaseDate}T00:00:00`).getTime();
    if (Number.isFinite(releaseTime)) return releaseTime > today.getTime();
  }
  return ["In Production", "Post Production", "Planned", "Rumored"].includes(item.status);
}

function comingSoonMarkup(item, mediaType = item.media_type || "movie") {
  return isComingSoon(item, mediaType) ? '<span class="coming-soon-badge">Coming Soon</span>' : "";
}

function typeOf(item, fallback = "movie") {
  if (item.media_type === "anime") return "anime";
  return item.media_type === "tv" || item.first_air_date || fallback === "tv" ? "tv" : "movie";
}

class NetworkConnectionError extends Error {
  constructor() {
    super("PRYPLAY couldn't reach the network. Check your connection and try again.");
    this.name = "NetworkConnectionError";
  }
}

async function api(path, params = {}, options = {}) {
  if (!apiKey) throw new Error("Add your TMDB API key in settings to load titles.");
  const url = new URL(`${API_ROOT}${path}`, window.location.origin);
  const headers = new Headers(options.headers);
  if (import.meta.env.PROD) headers.set("X-TMDB-API-Key", apiKey);
  else url.searchParams.set("api_key", apiKey);
  url.searchParams.set("language", readWebsitePreferences().language || "en-US");
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, value);
  }
  let response;
  try {
    response = await fetch(url, { ...options, headers });
  } catch (error) {
    if (error instanceof TypeError) throw new NetworkConnectionError();
    throw error;
  }
  if (!response.ok) {
    let detail = "";
    try {
      const data = await response.json();
      detail = data.status_message || "";
    } catch {
      detail = "";
    }
    throw new Error(detail || `TMDB request failed (${response.status}).`);
  }
  return response.json();
}

function animeCacheKey(query, variables) {
  const input = JSON.stringify({ query, variables });
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${ANIME_CACHE_PREFIX}${(hash >>> 0).toString(36)}`;
}

function readAniListCache(key) {
  try {
    const stored = JSON.parse(localStorage.getItem(key) || "null");
    return stored?.data && Number.isFinite(stored.savedAt) ? stored : null;
  } catch (error) {
    console.error("Unable to read cached AniList metadata:", error);
    return null;
  }
}

function writeAniListCache(key, data) {
  const value = JSON.stringify({ savedAt: Date.now(), data });
  if (value.length > ANIME_CACHE_MAX_CHARS) return;
  try {
    const keys = Object.keys(localStorage).filter((entryKey) => entryKey.startsWith(ANIME_CACHE_PREFIX));
    if (!keys.includes(key) && keys.length >= ANIME_CACHE_MAX_ENTRIES) {
      const oldest = keys.map((entryKey) => {
        try {
          return { key: entryKey, savedAt: Number(JSON.parse(localStorage.getItem(entryKey) || "null")?.savedAt || 0) };
        } catch (error) {
          console.warn("Discarding an invalid AniList cache entry.", error);
          return { key: entryKey, savedAt: 0 };
        }
      }).sort((left, right) => left.savedAt - right.savedAt)[0];
      if (oldest) localStorage.removeItem(oldest.key);
    }
    localStorage.setItem(key, value);
  } catch (error) {
    console.warn("Unable to cache AniList metadata in this browser:", error);
  }
}

function useCachedAniListData(cache, notify = false) {
  if (notify && !offlineAnimeNoticeShown) {
    offlineAnimeNoticeShown = true;
    showToast("Showing saved AniList information; it may be out of date.");
  }
  return cache.data;
}

async function anilistGraphql(query, variables = {}, options = {}) {
  const cacheKey = animeCacheKey(query, variables);
  const cached = readAniListCache(cacheKey);
  if (cached && Date.now() - cached.savedAt < ANIME_CACHE_FRESH_MS) return cached.data;

  let response;
  try {
    response = await fetch(ANILIST_API_URL, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: options.signal
    });
  } catch (error) {
    if (cached) return useCachedAniListData(cached, true);
    if (error instanceof TypeError) throw new NetworkConnectionError();
    throw error;
  }
  if (!response.ok) {
    if (cached && (response.status === 429 || response.status >= 500)) return useCachedAniListData(cached, true);
    throw new Error(`AniList request failed (${response.status}).`);
  }
  const payload = await response.json();
  if (payload.errors?.length) throw new Error(payload.errors[0].message || "AniList could not load anime data.");
  writeAniListCache(cacheKey, payload.data);
  return payload.data;
}

function normalizeAnime(media) {
  const year = media.startDate?.year || media.seasonYear;
  return {
    ...media,
    media_type: "anime",
    title: media.title?.english || media.title?.romaji || media.title?.native || "Untitled",
    poster_path: media.coverImage?.extraLarge || media.coverImage?.large || "",
    backdrop_path: media.bannerImage || media.coverImage?.extraLarge || "",
    overview: plainAnimeDescription(media.description || ""),
    vote_average: Number(media.averageScore || 0) / 10,
    vote_count: Number(media.popularity || 0),
    release_date: year ? `${year}-${String(media.startDate?.month || 1).padStart(2, "0")}-${String(media.startDate?.day || 1).padStart(2, "0")}` : "",
    original_language: "ja"
  };
}

function isAniListUnavailable(error) {
  const message = String(error?.message || "");
  return error instanceof NetworkConnectionError
    || /AniList request failed \((?:429|5\d\d)\)/i.test(message)
    || /rate.?limit|too many requests|temporarily unavailable|internal server error|AniList could not find this anime/i.test(message);
}

function isJapaneseAnimation(item) {
  return (item.genre_ids || []).includes(16)
    && (item.original_language === "ja" || (item.origin_country || []).includes("JP"));
}

function tmdbAnimeMedia(item, type, id = `tmdb-${type}-${item.id}`) {
  const title = titleOf(item);
  const releaseDate = item.release_date || item.first_air_date || "";
  const status = type === "movie"
    ? (item.status === "Released" ? "FINISHED" : "NOT_YET_RELEASED")
    : (["Ended", "Canceled"].includes(item.status) ? "FINISHED" : item.status ? "RELEASING" : "UNKNOWN");
  const reviews = (item.reviews?.results || []).map((review) => ({
    summary: review.content || "",
    rating: Number(review.author_details?.rating || 0) * 10,
    createdAt: Math.floor(new Date(review.created_at || 0).getTime() / 1000),
    user: { name: review.author || "TMDB member" }
  }));
  const cast = (item.credits?.cast || []).slice(0, 12).map((person) => ({
    role: person.character || "Character",
    node: { name: { full: person.name || "Unknown" } },
    voiceActors: []
  }));
  const staff = (item.credits?.crew || [])
    .filter((person) => ["Director", "Writer", "Screenplay", "Original Music Composer"].includes(person.job))
    .slice(0, 12)
    .map((person) => ({ role: person.job, node: { name: { full: person.name || "Unknown" } } }));
  const airingTime = item.next_episode_to_air?.air_date
    ? Math.floor(new Date(`${item.next_episode_to_air.air_date}T00:00:00`).getTime() / 1000)
    : 0;

  return {
    id,
    idMal: null,
    title: { english: title, romaji: item.original_name || item.original_title || title, native: "" },
    synonyms: [],
    description: item.overview || "",
    format: type === "movie" ? "MOVIE" : "TV",
    status,
    episodes: type === "tv" ? Number(item.number_of_episodes || 0) : 1,
    duration: Number(item.runtime || item.episode_run_time?.[0] || 0),
    seasonYear: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
    startDate: releaseDate ? {
      year: Number(releaseDate.slice(0, 4)) || null,
      month: Number(releaseDate.slice(5, 7)) || null,
      day: Number(releaseDate.slice(8, 10)) || null
    } : {},
    averageScore: Number(item.vote_average || 0) * 10,
    popularity: Number(item.popularity || item.vote_count || 0),
    source: "UNKNOWN",
    genres: (item.genres || []).map((genre) => genre.name).filter(Boolean),
    genreIds: item.genre_ids || [],
    tags: [],
    studios: { nodes: (item.production_companies || []).map((company) => ({ name: company.name, isAnimationStudio: false })) },
    bannerImage: imageUrl(item.backdrop_path, "w1280"),
    coverImage: {
      large: imageUrl(item.poster_path, "w342"),
      extraLarge: imageUrl(item.poster_path, "w500")
    },
    characters: { edges: cast },
    staff: { edges: staff },
    reviews: { nodes: reviews },
    recommendations: { nodes: [] },
    relations: { edges: [] },
    nextAiringEpisode: airingTime ? {
      airingAt: airingTime,
      episode: Number(item.next_episode_to_air?.episode_number || 0)
    } : null,
    tmdbId: String(item.id),
    tmdbType: type,
    tmdbSeasons: type === "tv" ? (item.seasons || []).filter((season) => season.season_number > 0) : [],
    animeSource: "tmdb"
  };
}

function animeFallbackNotice(message = "AniList is unavailable.") {
  return `<aside class="anime-fallback-notice" role="status"><strong>Using TMDB metadata backup</strong><span>${escapeHtml(message)} TMDB supplies metadata only; it is not a video server. AniList-specific airing schedules and tags may be unavailable.</span></aside>`;
}

function tmdbGenreId(category, type) {
  const genres = {
    action: { movie: 28, tv: 10759 },
    romance: { movie: 10749, tv: 0 },
    adventure: { movie: 12, tv: 10759 },
    fantasy: { movie: 14, tv: 10765 },
    comedy: { movie: 35, tv: 35 },
    horror: { movie: 27, tv: 0 },
    drama: { movie: 18, tv: 18 },
    mystery: { movie: 9648, tv: 9648 },
    "science-fiction": { movie: 878, tv: 10765 },
    supernatural: { movie: 14, tv: 10765 },
    sports: { movie: 0, tv: 0 }
  };
  return genres[category?.slug]?.[type] || 0;
}

async function fetchTmdbAnimeSearchResults(query, filters = {}, category = null) {
  const results = [];
  const studio = String(filters.studio || "").trim();
  let companyId = "";
  if (studio) {
    const companyData = await api("/search/company", { query: studio });
    const normalizedStudio = normalizedTitle(studio);
    const company = (companyData.results || []).find((item) => normalizedTitle(item.name).includes(normalizedStudio));
    if (!company) return [];
    companyId = String(company.id);
  }

  const queryText = String(query || "").trim();
  const year = /^\d{4}$/.test(filters.year || "") ? Number(filters.year) : null;
  const minScore = /^\d{1,3}$/.test(filters.rating || "") ? Number(filters.rating) / 10 : null;
  const status = filters.status === "ongoing" ? "0,2" : filters.status === "completed" ? "3" : "";
  const types = ["tv", "movie"];
  const useDiscover = Boolean(!queryText || companyId || status);
  const responses = await Promise.allSettled(types.map(async (type) => {
    if (useDiscover) {
      const categoryId = tmdbGenreId(category, type);
      const params = {
        with_original_language: "ja",
        with_genres: categoryId ? `16,${categoryId}` : "16",
        sort_by: "popularity.desc",
        include_adult: false,
        ...(companyId ? { with_companies: companyId } : {}),
        ...(year ? { [type === "movie" ? "primary_release_year" : "first_air_date_year"]: year } : {}),
        ...(minScore != null ? { "vote_average.gte": minScore, "vote_count.gte": 10 } : {}),
        ...(status && type === "tv" ? { with_status: status } : {})
      };
      return { type, items: (await api(`/discover/${type}`, params)).results || [] };
    }
    return {
      type,
      items: (await api(`/search/${type}`, { query: queryText, include_adult: false })).results || []
    };
  }));

  const errors = [];
  responses.forEach((result) => {
    if (result.status === "fulfilled") {
      results.push(...result.value.items
        .filter(isJapaneseAnimation)
        .map((item) => ({ ...item, media_type: result.value.type })));
    } else {
      errors.push(result.reason);
    }
  });
  if (!results.length && errors.length === responses.length) throw errors[0];

  const filtered = results.filter((item) => {
    const type = item.media_type;
    const categoryId = tmdbGenreId(category, type);
    const itemYear = Number(yearOf(item));
    return (!queryText || !useDiscover || `${titleOf(item)} ${item.overview || ""}`.toLocaleLowerCase().includes(queryText.toLocaleLowerCase()))
      && (!year || itemYear === year)
      && (minScore == null || Number(item.vote_average || 0) >= minScore)
      && (!categoryId || (item.genre_ids || []).includes(categoryId))
      && (!status || type === "tv" && (!item.status || (filters.status === "ongoing"
        ? !["Ended", "Canceled"].includes(item.status)
        : ["Ended", "Canceled"].includes(item.status))));
  });
  return [...new Map(filtered.map((item) => [`${item.media_type}:${item.id}`, item])).values()]
    .sort((left, right) => Number(right.popularity || 0) - Number(left.popularity || 0))
    .map((item) => normalizeAnime(tmdbAnimeMedia(item, item.media_type)));
}

async function findTmdbAnimeByTitle(title, preferredType = "") {
  const types = preferredType === "MOVIE" || preferredType === "movie"
    ? ["movie", "tv"]
    : preferredType === "TV" || preferredType === "tv"
      ? ["tv", "movie"]
      : ["tv", "movie"];
  const searches = await Promise.allSettled(types.map(async (type) => ({
    type,
    results: (await api(`/search/${type}`, { query: title, include_adult: false })).results || []
  })));
  const errors = searches.filter((result) => result.status === "rejected").map((result) => result.reason);
  const candidates = searches
    .filter((result) => result.status === "fulfilled")
    .flatMap((result) => result.value.results
      .filter(isJapaneseAnimation)
      .map((item) => ({ ...item, media_type: result.value.type })))
    .sort((left, right) => {
      const leftMatch = normalizedTitle(titleOf(left)) === normalizedTitle(title) ? 0 : 1;
      const rightMatch = normalizedTitle(titleOf(right)) === normalizedTitle(title) ? 0 : 1;
      return leftMatch - rightMatch || Number(right.popularity || 0) - Number(left.popularity || 0);
    });

  if (!candidates.length) {
    if (errors.length === searches.length) throw errors[0];
    throw new Error(`TMDB did not find a Japanese animation listing for “${title}”.`);
  }

  let lastError;
  for (const candidate of candidates.slice(0, 5)) {
    const details = await fetchTitleDetails(candidate.media_type, candidate.id);
    const isAnimation = (details.genres || []).some((genre) => Number(genre.id) === 16 || genre.name?.toLocaleLowerCase() === "animation");
    const isJapanese = details.original_language === "ja" || (details.origin_country || []).includes("JP");
    if (isAnimation && isJapanese) return { details, type: candidate.media_type };
    lastError = new Error(`TMDB did not confirm “${title}” as Japanese animation.`);
  }
  throw lastError || new Error(`TMDB could not verify an anime listing for “${title}”.`);
}

function verifyTmdbAnimeDetails(details, title) {
  const isAnimation = (details.genres || []).some((genre) => Number(genre.id) === 16 || genre.name?.toLocaleLowerCase() === "animation");
  const isJapanese = details.original_language === "ja" || (details.origin_country || []).includes("JP");
  if (!isAnimation || !isJapanese) throw new Error(`TMDB did not confirm “${title}” as Japanese animation.`);
}

function findAnimeCategory(term) {
  const normalized = String(term || "").trim().toLocaleLowerCase().replace(/[\s_-]+/g, "");
  return ANIME_CATEGORIES.find((category) => [category.name, category.slug, category.genre, category.tag]
    .filter(Boolean)
    .some((value) => value.toLocaleLowerCase().replace(/[\s_-]+/g, "") === normalized)) || null;
}

function plainAnimeDescription(description) {
  return String(description)
    .replace(/<br\s*\/?>|<\/p>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function readAnimePlaybackHistory() {
  try {
    const stored = JSON.parse(localStorage.getItem(ANIME_PLAYBACK_HISTORY_KEY) || "[]");
    return Array.isArray(stored) ? stored.filter((item) => item?.id && item?.tmdbId) : [];
  } catch (error) {
    console.error("Unable to read anime playback history:", error);
    return [];
  }
}

function readAnimeWatchlist() {
  try {
    const stored = JSON.parse(localStorage.getItem(ANIME_WATCHLIST_KEY) || "[]");
    return Array.isArray(stored) ? stored.filter((item) => item?.id && item?.status) : [];
  } catch (error) {
    console.error("Unable to read the anime watchlist:", error);
    return [];
  }
}

function saveAnimeWatchlistEntry(entry) {
  const watchlist = readAnimeWatchlist();
  const next = {
    ...watchlist.find((item) => String(item.id) === String(entry.id)),
    ...entry,
    id: String(entry.id),
    updatedAt: Date.now()
  };
  const updated = [next, ...watchlist.filter((item) => String(item.id) !== String(entry.id))].slice(0, 500);
  localStorage.setItem(ANIME_WATCHLIST_KEY, JSON.stringify(updated));
  return next;
}

function readAnimePlayEvents() {
  try {
    const stored = JSON.parse(localStorage.getItem(ANIME_PLAY_EVENTS_KEY) || "[]");
    return Array.isArray(stored) ? stored.filter((item) => item?.id && Number.isFinite(item.startedAt)) : [];
  } catch (error) {
    console.error("Unable to read anime playback events:", error);
    return [];
  }
}

function readAnimeFavorites() {
  try {
    const stored = JSON.parse(localStorage.getItem(ANIME_FAVORITES_KEY) || "[]");
    return Array.isArray(stored) ? stored.filter((item) => item?.id) : [];
  } catch (error) {
    console.error("Unable to read anime favorites:", error);
    return [];
  }
}

function animeStatusLabel(status) {
  return ({
    PLANNING: "Plan to Watch",
    CURRENT: "Watching",
    COMPLETED: "Completed",
    DROPPED: "Dropped",
    PAUSED: "On Hold"
  })[status] || "Not in watchlist";
}

async function parseAniListResponse(response) {
  const text = await response.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error("AniList account service returned an invalid response.");
  }
  if (!response.ok) throw new Error(payload.error || `AniList account request failed (${response.status}).`);
  if (payload.errors?.length) throw new Error(payload.errors[0].message || "AniList account request failed.");
  return payload;
}

async function fetchAniListAccount() {
  const response = await fetch("/api/anilist/me", { credentials: "same-origin" });
  if (response.status === 401) return null;
  const payload = await parseAniListResponse(response);
  return payload.data?.Viewer || null;
}

async function anilistAccountGraphql(query, variables = {}) {
  const response = await fetch("/api/anilist/graphql", {
    method: "POST",
    credentials: "same-origin",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables })
  });
  const payload = await parseAniListResponse(response);
  return payload.data;
}

async function fetchAniListWatchlist(userId) {
  const query = `query ($userId: Int!) {
    MediaListCollection(userId: $userId, type: ANIME) {
      lists { entries { mediaId status score progress updatedAt media {
        id idMal title { english romaji native } format episodes seasonYear averageScore popularity duration
        coverImage { large extraLarge } genres
      } } }
    }
  }`;
  const data = await anilistAccountGraphql(query, { userId: Number(userId) });
  return (data.MediaListCollection?.lists || []).flatMap((list) => list.entries || []).map((entry) => ({
    id: String(entry.mediaId),
    entryId: Number(entry.id),
    title: entry.media?.title?.english || entry.media?.title?.romaji || entry.media?.title?.native || "Anime",
    poster_path: entry.media?.coverImage?.extraLarge || entry.media?.coverImage?.large || "",
    year: entry.media?.seasonYear || "",
    format: entry.media?.format || "TV",
    episodes: entry.media?.episodes || 0,
    duration: entry.media?.duration || 0,
    vote_average: Number(entry.media?.averageScore || 0) / 10,
    status: entry.status,
    score: Number(entry.score || 0),
    progress: Number(entry.progress || 0),
    updatedAt: Number(entry.updatedAt || 0) * 1000
  }));
}

async function syncAniListWatchlistEntry(entry, updateScore = false) {
  const scoreField = updateScore ? ", $score: Float" : "";
  const scoreArgument = updateScore ? ", score: $score" : "";
  const query = `mutation ($mediaId: Int!, $status: MediaListStatus!${scoreField}) {
    SaveMediaListEntry(mediaId: $mediaId, status: $status${scoreArgument}) { id status score }
  }`;
  const variables = { mediaId: Number(entry.id), status: entry.status };
  if (updateScore) variables.score = Number.isFinite(Number(entry.score)) && entry.score !== "" ? Number(entry.score) : null;
  return anilistAccountGraphql(query, variables);
}

async function deleteAniListWatchlistEntry(entryId) {
  const query = `mutation ($entryId: Int!) { DeleteMediaListEntry(id: $entryId) { deleted } }`;
  return anilistAccountGraphql(query, { entryId: Number(entryId) });
}

function toggleAnimeFavorite(entry) {
  const favorites = readAnimeFavorites();
  const exists = favorites.some((item) => String(item.id) === String(entry.id));
  const updated = exists
    ? favorites.filter((item) => String(item.id) !== String(entry.id))
    : [{ ...entry, id: String(entry.id), updatedAt: Date.now() }, ...favorites].slice(0, 500);
  localStorage.setItem(ANIME_FAVORITES_KEY, JSON.stringify(updated));
  showToast(exists ? "Removed from anime favorites." : "Added to anime favorites.");
  return !exists;
}

async function updateAnimeListEntry(target) {
  const status = target.value;
  if (!status) return;
  const existing = readAnimeWatchlist().find((item) => String(item.id) === String(target.dataset.id));
  const entry = saveAnimeWatchlistEntry({
    ...existing,
    id: target.dataset.id,
    title: target.dataset.title,
    poster_path: target.dataset.poster,
    year: target.dataset.year,
    format: target.dataset.format,
    duration: Number(target.dataset.duration || 0),
    vote_average: Number(target.dataset.rating || 0),
    status,
    score: document.querySelector("#anime-list-score")?.value || existing?.score || ""
  });
  if (String(entry.id).startsWith("tmdb-")) {
    showToast(`Saved as ${animeStatusLabel(status)} on this device. TMDB-only titles cannot sync to AniList.`);
    return;
  }
  try {
    animeAccount ||= await fetchAniListAccount();
    if (!animeAccount) {
      showToast(`Saved as ${animeStatusLabel(status)} on this device. Connect AniList to sync.`);
      return;
    }
    const data = await syncAniListWatchlistEntry(entry);
    if (data.SaveMediaListEntry?.id) saveAnimeWatchlistEntry({ ...entry, entryId: Number(data.SaveMediaListEntry.id) });
    showToast(`Saved as ${animeStatusLabel(status)} and synced to AniList.`);
  } catch (error) {
    if (/connect an anilist account/i.test(error.message)) {
      showToast(`Saved as ${animeStatusLabel(status)} on this device. Connect AniList to sync.`);
      return;
    }
    showToast(`Saved on this device; AniList sync failed: ${error.message}`);
  }
}

async function updateAnimePersonalScore(target) {
  const score = target.value;
  const existing = readAnimeWatchlist().find((item) => String(item.id) === String(target.dataset.id));
  if (!existing) {
    showToast("Choose a watchlist status before saving a personal score.");
    target.value = "";
    return;
  }
  const entry = saveAnimeWatchlistEntry({ ...existing, score });
  if (String(entry.id).startsWith("tmdb-")) {
    showToast("Personal score saved on this device. TMDB-only titles cannot sync to AniList.");
    return;
  }
  try {
    animeAccount ||= await fetchAniListAccount();
    if (!animeAccount) {
      showToast("Personal score saved on this device. Connect AniList to sync.");
      return;
    }
    const data = await syncAniListWatchlistEntry(entry, true);
    if (data.SaveMediaListEntry?.id) saveAnimeWatchlistEntry({ ...entry, entryId: Number(data.SaveMediaListEntry.id) });
    showToast("Personal score saved and synced to AniList.");
  } catch (error) {
    if (/connect an anilist account/i.test(error.message)) {
      showToast("Personal score saved on this device. Connect AniList to sync.");
      return;
    }
    showToast(`Score saved on this device; AniList sync failed: ${error.message}`);
  }
}

async function removeAnimeListEntry(mediaId) {
  const entry = readAnimeWatchlist().find((item) => String(item.id) === String(mediaId));
  if (!entry) return;
  let remoteRemoved = true;
  if (entry.entryId) {
    try {
      await deleteAniListWatchlistEntry(entry.entryId);
    } catch (error) {
      if (/connect an anilist account/i.test(error.message)) remoteRemoved = false;
      else {
        showToast(`Could not remove the AniList entry: ${error.message}`);
        return;
      }
    }
  }
  localStorage.setItem(ANIME_WATCHLIST_KEY, JSON.stringify(readAnimeWatchlist().filter((item) => String(item.id) !== String(mediaId))));
  showToast(remoteRemoved ? "Removed anime from your watchlist." : "Removed locally. Reconnect AniList to remove its remote entry.");
  if (window.location.hash.startsWith("#/anime/library")) await renderAnimeLibrary();
}

function fetchAnimeDetails(id) {
  const key = String(id);
  if (!animeDetailsCache.has(key)) {
    const query = `query ($id: Int) {
      Media(id: $id, type: ANIME) {
      id idMal title { english romaji native } synonyms description format status episodes duration seasonYear startDate { year month day } averageScore popularity source genres tags { name category } bannerImage coverImage { large extraLarge }
        studios { nodes { name isAnimationStudio } }
        characters(perPage: 12, sort: [ROLE, RELEVANCE]) { edges { role node { name { full } } voiceActors(language: JAPANESE) { name { full } } } }
        staff(perPage: 12, sort: RELEVANCE) { edges { role node { name { full } } } }
        reviews(perPage: 10, sort: RATING_DESC) { nodes { summary body rating createdAt user { name } } }
        nextAiringEpisode { airingAt timeUntilAiring episode }
        recommendations(perPage: 8, sort: RATING_DESC) { nodes { mediaRecommendation { ${animeQueryFields()} } } }
        relations { edges { relationType node { id type format episodes title { english romaji } } } }
      }
    }`;
    const request = anilistGraphql(query, { id: Number(id) })
      .then((data) => {
        if (!data.Media) throw new Error("AniList could not find this anime.");
        return data.Media;
      })
      .catch((error) => { animeDetailsCache.delete(key); throw error; });
    animeDetailsCache.set(key, request);
  }
  return animeDetailsCache.get(key);
}

function currentLanguageCacheKey() {
  return readWebsitePreferences().language || "en-US";
}

function fetchTitleDetails(type, id) {
  const key = `${currentLanguageCacheKey()}:${type}:${id}`;
  if (!titleDetailsCache.has(key)) {
    const append = type === "movie"
      ? "credits,videos,images,reviews,release_dates"
      : "credits,videos,images,reviews,content_ratings";
    const request = api(`/${type}/${id}`, { append_to_response: append, include_image_language: "en,null" })
      .catch((error) => { titleDetailsCache.delete(key); throw error; });
    titleDetailsCache.set(key, request);
  }
  return titleDetailsCache.get(key);
}

function fetchSeasonDetails(showId, seasonNumber) {
  const key = `${currentLanguageCacheKey()}:tv:${showId}:season:${seasonNumber}`;
  if (!seasonDetailsCache.has(key)) {
    const request = api(`/tv/${showId}/season/${seasonNumber}`, {
      append_to_response: "credits,images",
      include_image_language: "en,null"
    }).catch((error) => { seasonDetailsCache.delete(key); throw error; });
    seasonDetailsCache.set(key, request);
  }
  return seasonDetailsCache.get(key);
}

function setLoading(label = "Finding something good...") {
  page.innerHTML = `<div class="state-screen"><span class="loader"></span><p>${escapeHtml(label)}</p></div>`;
}

function setError(error) {
  if (error instanceof NetworkConnectionError || !navigator.onLine) {
    renderNetworkError();
    return;
  }
  page.innerHTML = `<section class="state-screen error-state"><span class="state-icon">!</span><h1>We hit a little snag</h1><p>${escapeHtml(error.message || "Please try again in a moment.")}</p><button class="button button-primary" data-action="retry">Try again</button></section>`;
}

function errorTvMarkup(screen, variant) {
  return `<div class="error-art error-art-${variant}" aria-hidden="true">
    <span class="error-art-glow"></span>
    <span class="error-art-badge">${variant === "network" ? "SIGNAL LOST" : "LOST SCENE"}</span>
    <div class="error-tv-antenna"><span></span></div>
    <div class="error-tv">
      <div class="error-tv-bezel"><div class="error-tv-screen">${screen}</div></div>
      <div class="error-tv-controls"><span></span><span></span><i></i></div>
    </div>
    <span class="error-tv-foot error-tv-foot-left"></span>
    <span class="error-tv-foot error-tv-foot-right"></span>
  </div>`;
}

function renderNetworkError() {
  const offline = !navigator.onLine;
  const screen = `<span class="error-tv-brand">PRYPLAY</span>
    <strong class="error-tv-signal">NO SIGNAL</strong>
    <span class="error-tv-caption">CHECK YOUR CONNECTION</span>`;
  page.innerHTML = `<section class="app-error-screen network-error" aria-labelledby="network-error-title">
    ${errorTvMarkup(screen, "network")}
    <div class="error-copy">
      <span class="eyebrow">CONNECTION INTERRUPTED</span>
      <h1 id="network-error-title">No Internet<br><span>Connection.</span></h1>
      <p>Looks like we lost the signal. Check your connection and we’ll get your next story back on screen.</p>
      <div class="connection-status ${offline ? "is-offline" : "is-unreachable"}" role="status">
        <span class="connection-status-dot" aria-hidden="true"></span>
        ${offline ? "You’re offline" : "Network unavailable"}
      </div>
      <button class="button button-primary error-retry-button" type="button" data-action="retry-network">
        Try again <span aria-hidden="true">↻</span>
      </button>
    </div>
  </section>`;
}

function renderNotFound() {
  const screen = `<span class="error-tv-brand">PRYPLAY ORIGINALS</span>
    <strong class="error-tv-number">404</strong>
    <span class="error-tv-caption">SCENE NOT FOUND</span>`;
  page.innerHTML = `<section class="app-error-screen not-found-error" aria-labelledby="not-found-title">
    ${errorTvMarkup(screen, "not-found")}
    <div class="error-copy">
      <span class="eyebrow">OUT OF FRAME</span>
      <h1 id="not-found-title">Oops! Page<br><span>not found.</span></h1>
      <p>This story seems to have taken a different turn. Let’s get you back to something good.</p>
      <a class="button button-primary error-retry-button" href="#/">
        Go to Home <span aria-hidden="true">→</span>
      </a>
    </div>
  </section>`;
}

function showToast(message) {
  toastRoot.innerHTML = `<div class="toast">${escapeHtml(message)}</div>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastRoot.innerHTML = ""; }, 2800);
}

function setActiveNav(section) {
  document.querySelectorAll("[data-nav]").forEach((link) => {
    link.classList.toggle("active", link.dataset.nav === section);
  });
}

function setHeaderScroll() {
  header.classList.toggle("scrolled", window.scrollY > 24);
}
window.addEventListener("scroll", setHeaderScroll, { passive: true });

function stopHeroAutoplay() {
  if (heroTimer) window.clearTimeout(heroTimer);
  heroTimer = 0;
  heroPaused = false;
  heroTransitionToken += 1;
}

function cardMarkup(item, mediaType, playback = null) {
  mediaType = item.media_type || mediaType;
  const title = titleOf(item);
  const rating = Number(item.vote_average || 0).toFixed(1);
  const poster = item.poster_path;
  const posterSizes = "(max-width: 420px) 37vw, (max-width: 760px) 27vw, (max-width: 1200px) 13.3vw, 188px";
  const posterAction = playback ? "play" : "details";
  const playData = playback ? ` data-season="${playback.season || ""}" data-episode="${playback.episode || ""}" data-title="${escapeHtml(title)}" data-poster="${escapeHtml(item.poster_path || "")}" data-year="${escapeHtml(yearOf(item))}"` : "";
  return `<article class="movie-card" data-card="${mediaType}:${item.id}" tabindex="0" aria-label="View ${escapeHtml(title)}">
    <button class="card-poster" data-action="${posterAction}" data-type="${mediaType}" data-id="${item.id}"${playData} aria-label="${playback ? "Continue watching" : "View details for"} ${escapeHtml(title)}">
      ${poster ? `<img ${responsiveImageAttrs(poster, posterSizes)} alt="" loading="lazy" decoding="async">` : '<span class="poster-placeholder">PRY<span>PLAY</span></span>'}
      <span class="poster-shade"></span>
      ${comingSoonMarkup(item, mediaType)}
      <span class="card-play">${icon("play")}${playback ? '<span class="continue-badge">CONTINUE</span>' : ""}</span>
      <span class="rating-badge">${icon("star")} ${rating}</span>
    </button>
    <div class="card-meta"><div><h3>${escapeHtml(title)}</h3><p>${playback ? `Continue · S${escapeHtml(playback.season || "1")} E${escapeHtml(playback.episode || "1")}` : `${escapeHtml(yearOf(item))}${item.media_type ? ` <span class="dot">·</span> ${mediaType === "tv" ? "Series" : "Movie"}` : ""}`}</p></div>
      <button class="card-more" data-action="details" data-type="${mediaType}" data-id="${item.id}" aria-label="More about ${escapeHtml(title)}">${icon("info")}</button>
    </div>
  </article>`;
}

function rowMarkup(title, items, type, link = "", options = {}) {
  if (!items?.length && !options.managed) return "";
  const cards = (items || []).slice(0, 12).map((item) => cardMarkup(item, type, options.playbackById?.get(`${item.media_type || type}:${item.id}`))).join("");
  const emptyMessage = options.emptyMessage && !cards ? `<div class="discovery-empty">${escapeHtml(options.emptyMessage)}</div>` : "";
  const pinned = options.pinned || false;
  const pinControls = options.managed ? `<div class="section-manage">
        ${pinned ? `<button class="section-order-button" data-action="move-home-section" data-section="${options.sectionId}" data-direction="-1" aria-label="Move ${escapeHtml(title)} up" ${options.pinnedIndex === 0 ? "disabled" : ""}>↑</button>` : ""}
        <button class="section-pin-button${pinned ? " is-pinned" : ""}" data-action="toggle-home-pin" data-section="${options.sectionId}" aria-pressed="${pinned}" title="${pinned ? "Unpin section" : "Fix section at the top"}" aria-label="${pinned ? "Unpin" : "Fix"} ${escapeHtml(title)}">${icon("pin")}</button>
        ${pinned ? `<button class="section-order-button" data-action="move-home-section" data-section="${options.sectionId}" data-direction="1" aria-label="Move ${escapeHtml(title)} down" ${options.pinnedIndex === options.pinnedCount - 1 ? "disabled" : ""}>↓</button>` : ""}
      </div>` : "";
  const rowArrows = cards
    ? `<button class="row-arrow" data-scroll="-1" aria-label="Scroll ${escapeHtml(title)} left">${icon("back")}</button><button class="row-arrow" data-scroll="1" aria-label="Scroll ${escapeHtml(title)} right">${icon("chevron")}</button>`
    : "";
  return `<section class="content-row${options.managed ? " discovery-row" : ""}${pinned ? " is-fixed" : ""}"${options.sectionId ? ` data-home-section="${options.sectionId}"` : ""}>
    <div class="section-heading"><div><span class="eyebrow">CURATED FOR YOU</span><h2>${escapeHtml(title)}</h2></div>
      <div class="row-controls">${link ? `<a class="text-link" href="${link}">See all <span>↗</span></a>` : ""}${pinControls}${rowArrows}</div>
    </div>${cards ? `<div class="movie-rail" tabindex="0" aria-label="${escapeHtml(title)}">${cards}</div>` : emptyMessage}
  </section>`;
}

function topTenMarkup(title, items, type, link) {
  const seenIds = new Set();
  const seenTitles = new Set();
  const rankedItems = items.filter((item) => {
    if (!item || !item.id || !item.poster_path) return false;
    const mediaType = item.media_type || type;
    const idKey = `${mediaType}:${item.id}`;
    const titleKey = titleOf(item).trim().toLocaleLowerCase();
    if (seenIds.has(idKey) || seenTitles.has(titleKey)) return false;
    seenIds.add(idKey);
    seenTitles.add(titleKey);
    return true;
  }).slice(0, 10);
  if (!rankedItems.length) return "";

  const cards = rankedItems.map((item, index) => {
    const mediaType = item.media_type || type;
    const releaseDate = item.release_date || item.first_air_date;
    const releaseTime = releaseDate ? new Date(`${releaseDate}T00:00:00`).getTime() : NaN;
    const isRecentlyAdded = Number.isFinite(releaseTime)
      && releaseTime <= Date.now()
      && releaseTime >= Date.now() - 30 * 24 * 60 * 60 * 1000;
    return `<article class="top-ten-card" data-card="${mediaType}:${item.id}">
      <span class="top-ten-rank" aria-hidden="true">${index + 1}</span>
      <button class="top-ten-poster" data-action="details" data-type="${mediaType}" data-id="${item.id}" aria-label="View number ${index + 1}: ${escapeHtml(titleOf(item))}">
        <img ${responsiveImageAttrs(item.poster_path, "(max-width: 420px) 51vw, (max-width: 760px) 43vw, 20vw")} alt="${escapeHtml(titleOf(item))} poster" loading="lazy" decoding="async">
        ${isRecentlyAdded ? '<span class="recently-added-badge">Recently Added</span>' : ""}
        ${comingSoonMarkup(item, mediaType)}
        <span class="top-ten-poster-shade"></span>
        <span class="top-ten-card-play">${icon("play")}</span>
      </button>
      <div class="top-ten-card-meta"><h3>${escapeHtml(titleOf(item))}</h3><span>${escapeHtml(yearOf(item))}${yearOf(item) ? " · " : ""}${mediaType === "tv" ? "TV Show" : "Movie"}</span></div>
    </article>`;
  }).join("");
  return `<section class="content-row top-ten-section">
    <div class="section-heading"><div><span class="eyebrow">THE MOST WATCHED RIGHT NOW</span><h2>${escapeHtml(title)}</h2></div>
      <div class="row-controls"><a class="text-link" href="${link}">See all <span>↗</span></a>
        <button class="row-arrow" data-scroll="-1" aria-label="Scroll ${escapeHtml(title)} left">${icon("back")}</button>
        <button class="row-arrow" data-scroll="1" aria-label="Scroll ${escapeHtml(title)} right">${icon("chevron")}</button>
      </div>
    </div>
    <div class="top-ten-rail" tabindex="0" aria-label="${escapeHtml(title)}">${cards}</div>
  </section>`;
}

function highlightSearchText(value, query) {
  const terms = query.trim().split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!terms.length) return escapeHtml(value);
  const pattern = new RegExp(`(${terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return String(value).split(pattern).map((part) => {
    const isMatch = terms.some((term) => part.toLowerCase() === term.toLowerCase());
    return isMatch ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part);
  }).join("");
}

function closeSearchSuggestions() {
  if (searchDebounceTimer) window.clearTimeout(searchDebounceTimer);
  searchDebounceTimer = 0;
  searchRequestController?.abort();
  searchRequestController = null;
  searchSuggestions.hidden = true;
  searchSuggestions.innerHTML = "";
  searchSuggestionItems = [];
  activeSearchSuggestion = -1;
  searchInput.removeAttribute("aria-activedescendant");
}

function renderSearchSuggestionState(content, state = "") {
  searchSuggestions.innerHTML = `<div class="search-suggestion-state ${state}">${content}</div>`;
  searchSuggestions.hidden = false;
}

function renderSearchSuggestions(items, query) {
  searchSuggestionItems = items;
  activeSearchSuggestion = -1;
  if (!items.length) {
    renderSearchSuggestionState(`${animeMode ? "No anime" : "No movies or TV shows"} found for “${escapeHtml(query)}”. Try another title.`, "is-empty");
    return;
  }
  searchSuggestions.innerHTML = items.map((item, index) => {
    const type = item.media_type;
    const title = titleOf(item);
    const poster = type === "anime" ? item.poster_path : imageUrl(item.poster_path, "w92");
    const label = type === "anime" ? "Anime" : type === "tv" ? "TV Show" : "Movie";
    return `<button class="search-suggestion" id="search-suggestion-${index}" type="button" role="option" aria-selected="false" data-search-index="${index}" data-type="${type}" data-id="${item.id}">
      <span class="search-suggestion-poster">${poster ? `<img src="${poster}" alt="" loading="lazy" decoding="async">` : '<span class="search-poster-fallback">P</span>'}</span>
      <span class="search-suggestion-copy"><span class="search-suggestion-title">${highlightSearchText(title, query)}</span><span class="search-suggestion-meta">${escapeHtml(yearOf(item) || "Release date unknown")}<span aria-hidden="true">·</span>${label}</span></span>
      <span class="search-suggestion-type">${label}</span>
    </button>`;
  }).join("");
  searchSuggestions.hidden = false;
}

async function fetchSearchSuggestions(query) {
  searchRequestController?.abort();
  const controller = new AbortController();
  searchRequestController = controller;
  renderSearchSuggestionState(`<span class="suggestion-spinner"></span><span>${animeMode ? "Searching anime..." : "Searching movies and shows..."}</span>`, "is-loading");
  try {
    let items;
    if (animeMode) {
      const category = findAnimeCategory(query);
      const categoryVariable = category?.genre ? ", $genre: String" : category?.tag ? ", $tag: String" : "";
      const categoryQuery = category
        ? `categoryMatches: Page(page: 1, perPage: 7) { media(type: ANIME, ${category.genre ? `genre: $genre` : `tag: $tag`}, sort: TRENDING_DESC, isAdult: false) { ${animeQueryFields()} } }`
        : "";
      const request = `query ($search: String!${categoryVariable}) {
        titleMatches: Page(page: 1, perPage: 7) { media(search: $search, type: ANIME, sort: SEARCH_MATCH, isAdult: false) { ${animeQueryFields()} } }
        characterMatches: Character(search: $search) { media(type: ANIME, sort: [POPULARITY_DESC], page: 1, perPage: 5) { nodes { ${animeQueryFields()} } } }
        ${categoryQuery}
      }`;
      const variables = { search: query };
      if (category?.genre) variables.genre = category.genre;
      if (category?.tag) variables.tag = category.tag;
      const data = await anilistGraphql(request, variables, { signal: controller.signal });
      const matches = [
        ...(data.titleMatches?.media || []),
        ...(data.characterMatches?.media?.nodes || []),
        ...(data.categoryMatches?.media || [])
      ];
      items = [...new Map(matches.filter((item) => item?.id).map((item) => [String(item.id), normalizeAnime(item)])).values()]
        .sort((left, right) => animeFuzzyScore(left, query) - animeFuzzyScore(right, query))
        .slice(0, 7);
    } else {
      const data = await api("/search/multi", { query, page: 1, include_adult: false }, { signal: controller.signal });
      items = (data.results || []).filter((item) => (item.media_type === "movie" || item.media_type === "tv") && item.id);
    }
    if (controller.signal.aborted || query !== searchInput.value.trim()) return;
    renderSearchSuggestions(items.slice(0, 7), query);
  } catch (error) {
    if (error.name === "AbortError" || controller.signal.aborted) return;
    if (query !== searchInput.value.trim()) return;
    renderSearchSuggestionState(escapeHtml(error.message || "Suggestions are unavailable right now."), "is-error");
  } finally {
    if (searchRequestController === controller) searchRequestController = null;
  }
}

function handleSearchInput() {
  const query = searchInput.value.trim();
  if (searchDebounceTimer) window.clearTimeout(searchDebounceTimer);
  searchRequestController?.abort();
  searchRequestController = null;
  searchSuggestions.hidden = true;
  searchSuggestions.innerHTML = "";
  searchSuggestionItems = [];
  activeSearchSuggestion = -1;
  searchInput.removeAttribute("aria-activedescendant");
  if (query.length < (animeMode ? 2 : 3)) return;
  searchSuggestions.hidden = false;
  searchDebounceTimer = window.setTimeout(() => {
    searchDebounceTimer = 0;
    fetchSearchSuggestions(query);
  }, 280);
}

function setActiveSearchSuggestion(index) {
  const options = [...searchSuggestions.querySelectorAll("[data-search-index]")];
  if (!options.length) return;
  activeSearchSuggestion = (index + options.length) % options.length;
  options.forEach((option, optionIndex) => {
    const selected = optionIndex === activeSearchSuggestion;
    option.setAttribute("aria-selected", String(selected));
    if (selected) option.scrollIntoView({ block: "nearest" });
  });
  searchInput.setAttribute("aria-activedescendant", options[activeSearchSuggestion].id);
}

function selectSearchSuggestion(index) {
  const item = searchSuggestionItems[index];
  if (!item) return;
  closeSearchSuggestions();
  searchInput.value = titleOf(item);
  closeSearch();
  window.location.hash = item.media_type === "anime"
    ? animeDetailHash(item.id, { title: titleOf(item) })
    : `#/${item.media_type}/${item.id}`;
}

function skeletonCards(count = 6) {
  return Array.from({ length: count }, () => '<div class="skeleton-card"><div class="skeleton-poster"></div><div class="skeleton-line"></div><div class="skeleton-line short"></div></div>').join("");
}

async function categoryMarkup(movieGenres, tvGenres, mediaSamples) {
  const categories = new Map();
  for (const genre of movieGenres) {
    categories.set(genre.name.toLowerCase(), { name: genre.name, movieId: genre.id, tvId: null });
  }
  for (const genre of tvGenres) {
    const key = genre.name.toLowerCase();
    const targetKeys = key === "action & adventure"
      ? ["action", "adventure"]
      : key === "sci-fi & fantasy"
        ? ["science fiction", "fantasy"]
        : [key];
    for (const canonicalKey of targetKeys) {
      const category = categories.get(canonicalKey) || {
        name: canonicalKey === "science fiction" ? "Sci-Fi" : genre.name,
        movieId: null,
        tvId: null
      };
      if (canonicalKey === "science fiction") category.name = "Sci-Fi";
      category.tvId = genre.id;
      categories.set(canonicalKey, category);
    }
  }

  const preferredOrder = ["action", "adventure", "animation", "comedy", "crime", "documentary", "drama", "fantasy", "horror", "mystery", "romance", "science fiction", "thriller"];
  const mergedGenres = [...categories.entries()]
    .sort(([keyA], [keyB]) => {
      const orderA = preferredOrder.indexOf(keyA);
      const orderB = preferredOrder.indexOf(keyB);
      return (orderA === -1 ? Number.MAX_SAFE_INTEGER : orderA) - (orderB === -1 ? Number.MAX_SAFE_INTEGER : orderB);
    })
    .map(([, genre]) => genre);
  const usedBackdrops = new Set();
  const images = await Promise.all(mergedGenres.map(async (genre) => {
    const samples = mediaSamples
      .filter((item) => item.backdrop_path && Array.isArray(item.genre_ids))
      .filter((item) => {
        const mediaType = item.media_type || (item.first_air_date ? "tv" : "movie");
        const genreId = mediaType === "tv" ? genre.tvId : genre.movieId;
        return genreId && item.genre_ids.includes(genreId);
      })
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    const distinctSample = samples.find((item) => !usedBackdrops.has(item.backdrop_path)) || samples[0];
    if (distinctSample) {
      usedBackdrops.add(distinctSample.backdrop_path);
      return distinctSample.backdrop_path;
    }

    try {
      const endpoint = genre.movieId ? "/discover/movie" : "/discover/tv";
      const genreId = genre.movieId || genre.tvId;
      const data = await api(endpoint, { with_genres: genreId, sort_by: "popularity.desc", page: 1 });
      const result = data.results?.find((item) => item.backdrop_path && !usedBackdrops.has(item.backdrop_path))
        || data.results?.find((item) => item.backdrop_path);
      if (!result) return "";
      usedBackdrops.add(result.backdrop_path);
      return result.backdrop_path;
    } catch (error) {
      console.error(`Unable to load ${genre.name} genre imagery:`, error);
      return "";
    }
  }));

  const cards = mergedGenres.map((genre, index) => {
    const image = images[index]
      ? `<img class="genre-tile-image" ${responsiveImageAttrs(images[index], "(max-width: 760px) 188px, (max-width: 1050px) 25vw, 19vw", ["w185", "w342"])} alt="" loading="lazy" decoding="async">`
      : "";
    const params = new URLSearchParams({ name: genre.name });
    if (genre.tvId) params.set("tv", genre.tvId);
    return `<a class="genre-tile genre-${index % 6}" href="#/genre/${genre.movieId || 0}?${params}" aria-label="Explore ${escapeHtml(genre.name)} movies and shows">
      ${image}<span class="genre-tile-copy"><span class="genre-tile-kicker">DISCOVER</span><span class="genre-tile-name">${escapeHtml(genre.name)}</span></span><span class="genre-arrow" aria-hidden="true">↗</span>
    </a>`;
  }).join("");
  return `<div class="genre-grid genres-page-grid">${cards}</div>`;
}

function configPanel() {
  return `<section class="connect-panel suggestion-panel"><div class="connect-orb">✦</div><span class="eyebrow">CAN'T PICK A MOVIE?</span><h1>Let us<br><span>surprise you.</span></h1><p>Get a hand-picked movie suggestion based on what's popular right now.</p><button class="button button-primary" data-action="suggest-movie">Suggest a movie <span>→</span></button><small>Connect a TMDB API key to load live movie suggestions.</small><div class="suggestion-result" id="suggestion-result" aria-live="polite"></div></section>`;
}

function suggestionStrip() {
  return `<section class="suggestion-strip" id="suggestion-strip"><div><span class="eyebrow">NEED A LITTLE INSPIRATION?</span><h2>Your next movie night, sorted.</h2></div><button class="button button-primary" data-action="suggest-movie">Suggest a movie <span>→</span></button><div class="suggestion-result" id="suggestion-result" aria-live="polite"></div></section>`;
}

function readPlaybackHistory() {
  try {
    const stored = JSON.parse(localStorage.getItem(PLAYBACK_HISTORY_KEY) || "[]");
    return Array.isArray(stored) ? stored.filter((item) => item && item.id && ["movie", "tv"].includes(item.type)) : [];
  } catch (error) {
    console.error("Unable to read PRYPLAY playback history:", error);
    return [];
  }
}

function readWebsitePreferences() {
  try {
    const stored = JSON.parse(localStorage.getItem(WEBSITE_PREFERENCES_KEY) || "{}");
    const language = ["en-US", "hi-IN", "es-ES", "ko-KR", "ja-JP", "fr-FR"].includes(stored.language)
      ? stored.language
      : defaultPreferences.language;
    return {
      ...defaultPreferences,
      ...stored,
      theme: stored.theme === "light" ? "light" : "dark",
      animeMode: stored.animeMode === true,
      heroAutoplay: stored.heroAutoplay !== false,
      language,
      contentType: ["all", "movie", "tv"].includes(stored.contentType) ? stored.contentType : "all"
    };
  } catch (error) {
    console.error("Unable to read website preferences:", error);
    return { ...defaultPreferences };
  }
}

function readWatchlist() {
  try {
    const stored = JSON.parse(localStorage.getItem(WATCHLIST_KEY) || "[]");
    return Array.isArray(stored) ? stored.filter((item) => item?.id && ["movie", "tv"].includes(item.type)) : [];
  } catch (error) {
    console.error("Unable to read local watchlist:", error);
    return [];
  }
}

function readFavorites() {
  try {
    const stored = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
    return Array.isArray(stored) ? stored.filter((item) => item?.id && ["movie", "tv"].includes(item.type)) : [];
  } catch (error) {
    console.error("Unable to read local favorites:", error);
    return [];
  }
}

function applyWebsitePreferences(preferences = readWebsitePreferences()) {
  animeMode = preferences.animeMode === true;
  document.body.dataset.theme = preferences.theme;
  document.body.dataset.animeMode = String(animeMode);
  document.documentElement.dataset.theme = preferences.theme;
  document.documentElement.dataset.animeMode = String(animeMode);
  document.documentElement.lang = preferences.language.slice(0, 2);
  document.querySelector('meta[name="theme-color"]').content = animeMode ? "#000000" : preferences.theme === "light" ? "#f4f5f7" : "#09090b";
  document.querySelector("#search-input").placeholder = animeMode ? "Search anime..." : "Search titles...";
  document.querySelector("#search-input").setAttribute("aria-label", animeMode ? "Search anime" : "Search movies and TV shows");
}

function syncThemeToggle(theme = readWebsitePreferences().theme) {
  const nextTheme = theme === "light" ? "dark" : "light";
  themeToggle.setAttribute("aria-label", `Switch to ${nextTheme} mode`);
  themeToggle.setAttribute("title", `Switch to ${nextTheme} mode`);
  themeToggle.setAttribute("aria-pressed", String(theme === "light"));
}

function toggleTheme() {
  const preferences = readWebsitePreferences();
  const nextPreferences = { ...preferences, theme: preferences.theme === "dark" ? "light" : "dark" };
  try {
    localStorage.setItem(WEBSITE_PREFERENCES_KEY, JSON.stringify(nextPreferences));
  } catch (error) {
    console.error("Unable to save the theme preference:", error);
    showToast("Theme changed, but your preference could not be saved.");
  }
  applyWebsitePreferences(nextPreferences);
  syncThemeToggle(nextPreferences.theme);
}

function toggleAnimeMode() {
  const preferences = readWebsitePreferences();
  const nextPreferences = { ...preferences, animeMode: !animeMode };
  try {
    localStorage.setItem(WEBSITE_PREFERENCES_KEY, JSON.stringify(nextPreferences));
  } catch (error) {
    console.error("Unable to save the Anime Mode preference:", error);
    showToast("Anime Mode changed, but your preference could not be saved.");
  }
  applyWebsitePreferences(nextPreferences);
  syncAnimeModeToggle();
  const destination = animeMode ? "#/anime" : "#/";
  const alreadyThere = window.location.hash === destination;
  window.location.hash = destination;
  if (alreadyThere) navigate();
}

function syncAnimeModeToggle() {
  animeModeToggle.setAttribute("aria-pressed", String(animeMode));
  animeModeToggle.classList.toggle("is-active", animeMode);
}

function isWatchlisted(type, id) {
  return readWatchlist().some((item) => item.type === type && String(item.id) === String(id));
}

function isFavorited(type, id) {
  return readFavorites().some((item) => item.type === type && String(item.id) === String(id));
}

function toggleFavorite(item) {
  const favorites = readFavorites();
  const existingIndex = favorites.findIndex((entry) => entry.type === item.type && String(entry.id) === String(item.id));
  if (existingIndex >= 0) {
    favorites.splice(existingIndex, 1);
    showToast("Removed from Favorites.");
  } else {
    favorites.unshift({
      id: String(item.id),
      type: item.type,
      title: item.title || "Untitled",
      poster_path: item.poster_path || "",
      release_date: item.release_date || "",
      vote_average: Number(item.vote_average || 0),
      addedAt: Date.now()
    });
    showToast("Added to Favorites.");
  }
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  return existingIndex < 0;
}

function toggleWatchlist(item) {
  const watchlist = readWatchlist();
  const existingIndex = watchlist.findIndex((entry) => entry.type === item.type && String(entry.id) === String(item.id));
  if (existingIndex >= 0) {
    watchlist.splice(existingIndex, 1);
    showToast("Removed from My Watchlist.");
  } else {
    watchlist.unshift({
      id: String(item.id),
      type: item.type,
      title: item.title || "Untitled",
      poster_path: item.poster_path || "",
      release_date: item.release_date || "",
      vote_average: Number(item.vote_average || 0),
      addedAt: Date.now()
    });
    showToast("Added to My Watchlist.");
  }
  localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchlist));
  return existingIndex < 0;
}

function renderLocalLibrary(view) {
  setActiveNav("");
  const entries = view === "favorites"
    ? readFavorites()
    : view === "watchlist"
      ? readWatchlist()
      : readPlaybackHistory();
  const title = view === "favorites"
    ? "Favorites"
    : view === "watchlist"
      ? "Watch Later"
      : "History";
  const eyebrow = view === "favorites"
    ? "YOUR PERSONAL PICKS"
    : view === "watchlist"
      ? "SAVED FOR LATER"
      : "RECENTLY STARTED";

  if (!entries.length) {
    const message = view === "favorites"
      ? "Add titles to Favorites from their detail pages."
      : view === "watchlist"
        ? "Save movies and shows to Watch Later from their detail pages."
        : "Titles you start watching will be saved here on this device.";
    page.innerHTML = `<section class="listing-page local-library-page"><div class="listing-heading"><span class="eyebrow">${eyebrow}</span><h1>${title}<span class="heading-period">.</span></h1><p>Your personal collection, stored locally.</p></div><div class="empty-state"><span>✦</span><h2>Nothing here just yet</h2><p>${message}</p><a class="button button-outline" href="#/">Explore PRYPLAY</a></div></section>`;
    return;
  }

  const cards = entries.map((entry) => {
    const item = {
      id: entry.id,
      media_type: entry.type,
      title: entry.title,
      poster_path: entry.poster_path,
      release_date: entry.release_date || "",
      vote_average: entry.vote_average || 0
    };
    const removalAction = view === "favorites"
      ? "remove-favorite"
      : view === "watchlist"
        ? "remove-watchlist"
        : "";
    const removalLabel = view === "favorites"
      ? "Remove from Favorites"
      : "Remove from Watch Later";
    return `<div class="library-card">${cardMarkup(item, entry.type, view === "history" ? entry : null)}${removalAction
      ? `<button class="library-remove" data-action="${removalAction}" data-type="${entry.type}" data-id="${escapeHtml(entry.id)}">${removalLabel}</button>`
      : `<p class="library-watched-date">Last started ${entry.lastWatched ? new Date(entry.lastWatched).toLocaleDateString() : "Recently"}</p>`}</div>`;
  }).join("");
  page.innerHTML = `<section class="listing-page local-library-page"><div class="listing-heading"><span class="eyebrow">${eyebrow}</span><h1>${title}<span class="heading-period">.</span></h1><p>Your personal collection, stored locally.</p></div><div class="listing-grid">${cards}</div></section>`;
}

function readPinnedHomeSections() {
  try {
    const stored = JSON.parse(localStorage.getItem(PINNED_HOME_SECTIONS_KEY) || "[]");
    return Array.isArray(stored) ? [...new Set(stored.filter((id) => typeof id === "string"))] : [];
  } catch (error) {
    console.error("Unable to read pinned homepage sections:", error);
    return [];
  }
}

function writePinnedHomeSections(sections) {
  localStorage.setItem(PINNED_HOME_SECTIONS_KEY, JSON.stringify(sections));
}

function shuffled(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const otherIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[otherIndex]] = [result[otherIndex], result[index]];
  }
  return result;
}

async function fetchDiscovery(path, params) {
  try {
    const data = await api(path, params);
    return { items: data.results || [], error: "" };
  } catch (error) {
    if (error instanceof NetworkConnectionError) throw error;
    console.error(`Unable to load homepage discovery row from ${path}:`, error);
    return { items: [], error: "This row couldn't be loaded. Refresh to try again." };
  }
}

async function fetchKeywordDiscovery(query) {
  try {
    const isEmmy = /emmy/i.test(query);
    const searchTerms = isEmmy ? [query, "Emmy", "Primetime Emmy", "Emmy winner"] : [query];
    const keywordResults = await Promise.all(searchTerms.map((term) => api("/search/keyword", { query: term })));
    const matchingKeywords = keywordResults.flatMap((data) => data.results || []).filter((item) => {
      const label = (item.name || "").toLowerCase();
      return isEmmy
        ? label.includes("emmy") && /(winner|winning)/.test(label) && !label.includes("nominee")
        : label.includes("manga");
    }).filter((item, index, items) => items.findIndex((candidate) => candidate.id === item.id) === index).slice(0, 8);
    if (!matchingKeywords.length) return { items: [], error: "" };
    const results = await api("/discover/tv", {
      with_keywords: matchingKeywords.map((item) => item.id).join("|"),
      sort_by: "popularity.desc",
      "vote_count.gte": 25
    });
    return { items: results.results || [], error: "" };
  } catch (error) {
    if (error instanceof NetworkConnectionError) throw error;
    console.error(`Unable to load TMDB keyword row for "${query}":`, error);
    return { items: [], error: "This row couldn't be loaded. Refresh to try again." };
  }
}

function renderManagedHomeRows(rows) {
  const container = document.querySelector("#homepage-discovery-rows");
  if (!container) return;
  const rowById = new Map(rows.map((row) => [row.id, row]));
  const pinned = readPinnedHomeSections().filter((id) => rowById.has(id));
  const unpinned = (homeShuffleOrder || rows.map((row) => row.id)).filter((id) => rowById.has(id) && !pinned.includes(id));
  const order = [...pinned, ...unpinned];
  const seenTitles = new Set();
  const uniqueItemsById = new Map();
  const dedupeOrder = ["continue-watching", ...order.filter((id) => id !== "continue-watching")];
  dedupeOrder.forEach((id) => {
    const row = rowById.get(id);
    const uniqueItems = row.items.filter((item) => {
      if (!item?.id || !item.poster_path) return false;
      const mediaKey = `${item.media_type || row.type}:${item.id}`;
      const titleKey = titleOf(item).trim().toLocaleLowerCase();
      if (seenTitles.has(mediaKey) || seenTitles.has(titleKey)) return false;
      seenTitles.add(mediaKey);
      seenTitles.add(titleKey);
      return true;
    }).slice(0, 12);
    uniqueItemsById.set(id, uniqueItems);
  });
  const markup = order.map((id) => {
    const row = rowById.get(id);
    const uniqueItems = uniqueItemsById.get(id) || [];
    const playbackById = row.playbackById || new Map();
    return rowMarkup(row.title, uniqueItems, row.type, "", {
      managed: true,
      sectionId: id,
      pinned: pinned.includes(id),
      pinnedIndex: pinned.indexOf(id),
      pinnedCount: pinned.length,
      playbackById,
      emptyMessage: row.emptyMessage || row.error || (id === "continue-watching"
        ? "Play a movie or show and it will appear here for easy access."
        : "No matching titles are available in this row right now.")
    });
  }).join("");
  container.innerHTML = markup;
}

function updatePinnedSection(action, sectionId, direction = 0) {
  const rowIds = new Set(activeHomeRows.map((row) => row.id));
  const pinned = readPinnedHomeSections().filter((id) => rowIds.has(id));
  if (action === "toggle") {
    const index = pinned.indexOf(sectionId);
    if (index === -1) pinned.push(sectionId);
    else pinned.splice(index, 1);
  } else {
    const index = pinned.indexOf(sectionId);
    const nextIndex = index + direction;
    if (index === -1 || nextIndex < 0 || nextIndex >= pinned.length) return;
    [pinned[index], pinned[nextIndex]] = [pinned[nextIndex], pinned[index]];
  }
  writePinnedHomeSections(pinned);
  renderManagedHomeRows(activeHomeRows);
}

function downloadPageMarkup() {
  return `<section class="download-page" aria-labelledby="download-page-title">
    <header class="download-page-heading">
      <span class="eyebrow">TAKE PRYPLAY WITH YOU</span>
      <h1 id="download-page-title">Choose your device<span class="heading-period">.</span></h1>
      <p>Get the PRYPLAY experience on the device you use every day.</p>
    </header>
    <div class="download-platform-grid">
      <article class="download-platform-card">
        <span class="download-platform-icon" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M4 5h11v10H4zM17 5h11v10H17zM4 17h11v10H4zM17 17h11v10H17z"/></svg></span>
        <div><h2>Windows</h2><p>Install the native 64-bit PRYPLAY app on your Windows PC.</p></div>
        <a class="button button-primary download-platform-action" href="https://github.com/Priyanshu84iya/PRYPLAY-WEB-APP/releases/download/1.0.0/PRYPLAY-Setup-1.0.0-x64.exe">Download for Windows <span aria-hidden="true">↓</span></a>
      </article>
      <article class="download-platform-card">
        <span class="download-platform-icon" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M9 11.5a7 7 0 0 1 14 0v9H9zM12 5 9.5 2M20 5l2.5-3M5 13v6M27 13v6M12 15h.01M20 15h.01M12 21v5m8-5v5"/></svg></span>
        <div><h2>Android</h2><p>Install PRYPLAY from your browser for a quick, app-like experience.</p></div>
        <p class="download-platform-note">If the install prompt is unavailable, use your browser menu to install the app.</p>
        <button class="button button-primary download-platform-action" type="button" data-action="install-pwa" data-platform="android">Install on Android <span aria-hidden="true">→</span></button>
      </article>
      <article class="download-platform-card">
        <span class="download-platform-icon" aria-hidden="true"><svg viewBox="0 0 32 32"><rect x="7" y="2.5" width="18" height="27" rx="3.5"/><path d="M13 6h6M15 25.5h2"/></svg></span>
        <div><h2>iPhone</h2><p>Install from Safari: tap <strong>Share</strong>, then choose <strong>Add to Home Screen</strong>.</p></div>
        <button class="button button-outline download-platform-action" type="button" data-action="download-instructions" data-platform="ios">Safari install instructions <span aria-hidden="true">→</span></button>
      </article>
      <article class="download-platform-card">
        <span class="download-platform-icon" aria-hidden="true"><svg viewBox="0 0 32 32"><rect x="4" y="4" width="24" height="19" rx="2"/><path d="M2 28h28l-2-5H4zM12 28l1-5m6 5-1-5"/></svg></span>
        <div><h2>macOS</h2><p>In Chrome or Edge, open the browser menu and choose <strong>Install PRYPLAY</strong>.</p></div>
        <button class="button button-outline download-platform-action" type="button" data-action="download-instructions" data-platform="macos">Browser install instructions <span aria-hidden="true">→</span></button>
      </article>
    </div>
    <p class="download-install-status" id="download-install-status" role="status" aria-live="polite"></p>
  </section>`;
}

function renderDownloadPage() {
  closeSearchSuggestions();
  stopHeroAutoplay();
  setActiveNav("download");
  page.innerHTML = downloadPageMarkup();
}

function showDownloadAnnouncement() {
  if (downloadAnnouncementDismissed) return;
  modalRoot.innerHTML = `<div class="modal-backdrop download-announcement-backdrop"><section class="modal download-announcement-modal" role="dialog" aria-modal="true" aria-labelledby="download-announcement-title">
    <button class="modal-close" type="button" data-dismiss-modal="download-announcement" aria-label="Close announcement">${icon("close")}</button>
    <span class="eyebrow">PRYPLAY, EVERYWHERE</span>
    <h2 id="download-announcement-title">PRYPLAY is available on all your devices. Download now!</h2>
    <a class="button button-primary download-announcement-cta" href="#/download" data-dismiss-modal="download-announcement">Download Now <span aria-hidden="true">→</span></a>
  </section></div>`;
  document.querySelector(".download-announcement-modal .modal-close")?.focus();
}

function setDownloadStatus(message) {
  const status = document.querySelector("#download-install-status");
  if (status) status.textContent = message;
}

function showDownloadInstructions(platform) {
  const instructions = {
    android: "On Android, open PRYPLAY in Chrome and choose Install app from the browser menu if the install prompt does not appear.",
    ios: "In Safari on your iPhone, tap the Share button, scroll if needed, then tap Add to Home Screen and confirm.",
    macos: "In Chrome or Edge on macOS, open the browser menu and select Install PRYPLAY. In Safari on supported macOS versions, use File > Add to Dock."
  };
  if (instructions[platform]) setDownloadStatus(instructions[platform]);
}

async function installPwa(platform) {
  if (platform !== "android") return;
  if (!deferredInstallPrompt) {
    showDownloadInstructions(platform);
    return;
  }

  const installPrompt = deferredInstallPrompt;
  deferredInstallPrompt = null;
  try {
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setDownloadStatus(choice.outcome === "accepted"
      ? "PRYPLAY was installed successfully."
      : "Installation was canceled. You can try again from your browser menu.");
  } catch (error) {
    console.error("PRYPLAY install prompt failed.", error);
    setDownloadStatus("The install prompt could not be opened. Use your browser menu to install PRYPLAY.");
  }
}

async function renderHome() {
  closeSearchSuggestions();
  stopHeroAutoplay();
  setActiveNav("home");
  showDownloadAnnouncement();
  if (!apiKey) {
    page.innerHTML = `${configPanel()}<section class="content-row preview-row"><div class="section-heading"><div><span class="eyebrow">BUILT FOR MOVIE NIGHTS</span><h2>Meet PRYPLAY</h2></div></div><p class="muted-copy">A cinematic home for trending releases, fan-favorite shows and the stories you haven't discovered yet.</p></section>`;
    return;
  }
  page.innerHTML = `<div class="hero-skeleton"></div><div id="homepage-discovery-rows"></div>${suggestionStrip()}<section class="content-row"><div class="section-heading"><div><span class="eyebrow">RIGHT NOW</span><h2>Trending this week</h2></div></div><div class="movie-rail">${skeletonCards()}</div></section>`;
  try {
    const history = readPlaybackHistory();
    const [
      trending, popularTv, popularMovies, topRated, indiaMovies, worldMovies, indiaShows, worldShows,
      tvMysteries, usTv, tvComedy, popcornFilms, acclaimedTv, emmyTv, mangaTv, bingeTv, nextWatch
    ] = await Promise.all([
      api("/trending/all/week"),
      api("/tv/popular"),
      api("/movie/popular"),
      api("/movie/top_rated"),
      api("/discover/movie", { region: "IN", sort_by: "popularity.desc", page: 1 }),
      api("/trending/movie/week"),
      api("/discover/tv", { with_origin_country: "IN", sort_by: "popularity.desc", page: 1 }),
      api("/trending/tv/week"),
      fetchDiscovery("/discover/tv", { with_genres: "80,9648", sort_by: "popularity.desc", "vote_count.gte": 50 }),
      fetchDiscovery("/discover/tv", { with_origin_country: "US", sort_by: "popularity.desc" }),
      fetchDiscovery("/discover/tv", { with_genres: "35", sort_by: "popularity.desc" }),
      fetchDiscovery("/discover/movie", { with_genres: "12,28,878", sort_by: "popularity.desc", "vote_average.gte": 6.5, "vote_count.gte": 100 }),
      fetchDiscovery("/discover/tv", { with_genres: "10759,18", sort_by: "vote_average.desc", "vote_average.gte": 7.5, "vote_count.gte": 100 }),
      fetchKeywordDiscovery("Emmy Award"),
      fetchKeywordDiscovery("manga"),
      fetchDiscovery("/discover/tv", { with_genres: "18,35,10759", sort_by: "popularity.desc", "vote_count.gte": 250 }),
      history.length
        ? fetchDiscovery(`/${history[0].type}/${history[0].id}/recommendations`, { page: 1 })
        : Promise.resolve({ items: [], error: "" })
    ]);
    const seenHeroItems = new Set();
    heroItems = (trending.results || []).filter((item) => {
      if (!item.backdrop_path || !["movie", "tv"].includes(item.media_type)) return false;
      const key = `${item.media_type}:${item.id}`;
      if (seenHeroItems.has(key)) return false;
      seenHeroItems.add(key);
      return true;
    }).slice(0, 5);
    heroIndex = 0;
    const hero = heroItems[0];
    const playbackItems = history.filter((item) => item.title && item.poster_path).map((item) => ({
      id: item.id,
      media_type: item.type,
      title: item.title,
      poster_path: item.poster_path,
      release_date: item.release_date || "",
      vote_average: item.vote_average || 0
    }));
    const playbackById = new Map(history.map((item) => [`${item.type}:${item.id}`, item]));
    const nextCandidates = nextWatch.items.length
      ? nextWatch.items.map((item) => ({ ...item, media_type: item.media_type || history[0]?.type || "tv" }))
      : [...(trending.results || []), ...(popularTv.results || []).map((item) => ({ ...item, media_type: "tv" })), ...(popularMovies.results || []).map((item) => ({ ...item, media_type: "movie" }))];
    const allHomeRows = [
      { id: "continue-watching", title: "Continue Watching", type: "tv", items: playbackItems, playbackById },
      { id: "your-next-watch", title: "Your Next Watch", type: "tv", items: nextCandidates, error: nextWatch.error },
      { id: "tv-thrillers-mysteries", title: "TV Thrillers & Mysteries", type: "tv", items: tvMysteries.items.map((item) => ({ ...item, media_type: "tv" })), error: tvMysteries.error },
      { id: "us-tv-shows", title: "US TV Shows", type: "tv", items: usTv.items.map((item) => ({ ...item, media_type: "tv" })), error: usTv.error },
      { id: "tv-comedy", title: "TV Comedy", type: "tv", items: tvComedy.items.map((item) => ({ ...item, media_type: "tv" })), error: tvComedy.error },
      { id: "popcorn-films", title: "Perfect Popcorn Films", type: "movie", items: popcornFilms.items.map((item) => ({ ...item, media_type: "movie" })), error: popcornFilms.error },
      { id: "critically-acclaimed-tv", title: "Critically Acclaimed Exciting TV Shows", type: "tv", items: acclaimedTv.items.map((item) => ({ ...item, media_type: "tv" })), error: acclaimedTv.error },
      { id: "emmy-winning-shows", title: "Emmy-Winning Shows", type: "tv", items: emmyTv.items.map((item) => ({ ...item, media_type: "tv" })), error: emmyTv.error, emptyMessage: "TMDB has no Emmy-tagged shows available for this collection yet." },
      { id: "manga-tv-shows", title: "TV Shows Based on Manga", type: "tv", items: mangaTv.items.map((item) => ({ ...item, media_type: "tv" })), error: mangaTv.error, emptyMessage: "TMDB has no manga-tagged shows available for this collection yet." },
      { id: "binge-worthy-tv", title: "Binge-Worthy TV Shows", type: "tv", items: bingeTv.items.map((item) => ({ ...item, media_type: "tv" })), error: bingeTv.error }
    ];
    const contentType = readWebsitePreferences().contentType;
    const homeRows = allHomeRows.filter((row) => row.id === "continue-watching" || contentType === "all" || row.type === contentType);
    activeHomeRows = homeRows;
    if (!homeShuffleOrder) homeShuffleOrder = shuffled(homeRows.map((row) => row.id));
    page.innerHTML = `${hero ? heroMarkup(hero) : ""}<div id="homepage-discovery-rows"></div>${suggestionStrip()}${rowMarkup("Trending this week", trending.results, "movie", "#/movies")}${topTenMarkup("Top 10 Movies in India", indiaMovies.results, "movie", "#/movies")}${topTenMarkup("Top 10 Movies in the World", worldMovies.results, "movie", "#/movies")}${rowMarkup("Popular series", popularTv.results, "tv", "#/tv")}${topTenMarkup("Top 10 Shows in India", indiaShows.results, "tv", "#/tv")}${topTenMarkup("Top 10 Shows in the World", worldShows.results, "tv", "#/tv")}${rowMarkup("Top rated movies", topRated.results, "movie", "#/movies")}${rowMarkup("Popular movies", popularMovies.results, "movie", "#/movies")}`;
    renderManagedHomeRows(homeRows);
    bindHero();
    scheduleHeroAutoplay();
  } catch (error) {
    setError(error);
  }
}

function animeDetailHash(id, metadata = {}) {
  const params = new URLSearchParams();
  if (metadata.title) params.set("title", metadata.title);
  if (metadata.source === "tmdb" && metadata.tmdbId) {
    params.set("source", "tmdb");
    params.set("tmdb", metadata.tmdbId);
    params.set("media", metadata.playerType || "tv");
  }
  const query = params.toString();
  return `#/anime/${encodeURIComponent(id)}${query ? `?${query}` : ""}`;
}

function animeCardMarkup(item, playback = null) {
  const anime = playback ? { ...item, id: playback.id } : item;
  const title = playback?.title || anime.title;
  const poster = playback?.poster_path || anime.poster_path;
  const season = playback?.season || "1";
  const episode = playback?.episode || "1";
  const source = playback?.source || anime.animeSource || "";
  const tmdbId = playback?.tmdbId || anime.tmdbId || "";
  const playerType = playback?.type || anime.tmdbType || (anime.format === "MOVIE" ? "movie" : "tv");
  const metadata = `data-source="${escapeHtml(source)}" data-tmdb-id="${escapeHtml(tmdbId)}" data-player-type="${escapeHtml(playerType)}" data-title="${escapeHtml(title)}" data-poster="${escapeHtml(poster || "")}" data-year="${escapeHtml(playback?.year || yearOf(anime))}" data-rating="${Number(anime.vote_average || 0)}" data-duration="${Number(playback?.duration || anime.duration || 0)}"`;
  return `<article class="movie-card anime-card">
    <button class="card-poster" data-action="${playback ? "watch-anime-history" : "anime-details"}" data-id="${escapeHtml(anime.id)}" ${metadata} data-format="${escapeHtml(playback?.format || anime.format || "TV")}" data-season="${escapeHtml(season)}" data-episode="${escapeHtml(episode)}" aria-label="${playback ? "Continue watching" : "View details for"} ${escapeHtml(title)}">
      ${poster ? `<img src="${escapeHtml(poster)}" alt="" loading="lazy" decoding="async">` : '<span class="poster-placeholder">PRY<span>PLAY</span></span>'}
      <span class="poster-shade"></span><span class="card-play">${icon("play")}${playback ? '<span class="continue-badge">CONTINUE</span>' : ""}</span>
      <span class="rating-badge">${icon("star")} ${Number(anime.vote_average || 0).toFixed(1)}</span>
    </button>
    <div class="card-meta"><div><h3>${escapeHtml(title)}</h3><p>${playback ? `Continue · S${escapeHtml(season)} E${escapeHtml(episode)}` : `${escapeHtml(yearOf(anime))} · Anime`}</p></div>
      <button class="card-more" data-action="anime-details" data-id="${escapeHtml(anime.id)}" ${metadata} data-format="${escapeHtml(anime.format || "TV")}" aria-label="More about ${escapeHtml(title)}">${icon("info")}</button>
    </div>
  </article>`;
}

function animeRowMarkup(title, items, options = {}) {
  const cards = (items || []).slice(0, 12).map((item) => animeCardMarkup(item, options.playbackById?.get(String(item.id)))).join("");
  return `<section class="content-row anime-content-row">
    <div class="section-heading"><div><span class="eyebrow">${options.eyebrow || "ANIME, PICKED FOR YOU"}</span><h2>${escapeHtml(title)}</h2></div>
      ${cards ? `<div class="row-controls"><button class="row-arrow" data-scroll="-1" aria-label="Scroll ${escapeHtml(title)} left">${icon("back")}</button><button class="row-arrow" data-scroll="1" aria-label="Scroll ${escapeHtml(title)} right">${icon("chevron")}</button></div>` : ""}
    </div>${cards ? `<div class="movie-rail" tabindex="0" aria-label="${escapeHtml(title)}">${cards}</div>` : `<p class="muted-copy">${escapeHtml(options.emptyMessage || "Start watching anime and your picks will show up here.")}</p>`}
  </section>`;
}

function animeQueryFields() {
  return "id idMal title { english romaji native } synonyms description format status episodes duration seasonYear startDate { year month day } averageScore popularity source genres tags { name category } studios { nodes { name isAnimationStudio } } bannerImage coverImage { large extraLarge }";
}

function animeToolsMarkup() {
  return `<nav class="anime-tools" aria-label="Anime discovery tools">
    <a class="button button-outline" href="#/anime/categories">Browse genres</a>
    <a class="button button-outline" href="#/anime/schedule">Airing schedule</a>
    <a class="button button-outline" href="#/anime/library">My anime</a>
    <button class="button button-primary" type="button" data-action="anime-surprise">${icon("shuffle")} Surprise Me</button>
  </nav>`;
}

async function renderAnimeHomeFromTmdb(anilistError) {
  const history = readAnimePlaybackHistory().slice(0, 3);
  try {
    const [allResult, airingResult] = await Promise.allSettled([
      fetchTmdbAnimeSearchResults("", {}),
      fetchTmdbAnimeSearchResults("", { status: "ongoing" })
    ]);
    if (allResult.status === "rejected") throw allResult.reason;
    const items = allResult.value;
    const airing = airingResult.status === "fulfilled" ? airingResult.value : [];
    if (airingResult.status === "rejected") console.warn("TMDB anime airing discovery is unavailable.", airingResult.reason);
    if (!items.length) throw new Error("TMDB returned no Japanese animation metadata.");

    const byPopularity = [...items].sort((left, right) => Number(right.popularity || 0) - Number(left.popularity || 0));
    const byRelease = [...items].sort((left, right) => String(right.release_date || "").localeCompare(String(left.release_date || "")));
    heroItems = byRelease.filter((item) => item.backdrop_path).slice(0, 5);
    heroIndex = 0;
    const playbackById = new Map(history.map((entry) => [String(entry.id), entry]));
    const continueItems = history.filter((entry) => entry.tmdbId && entry.title).map((entry) => normalizeAnime(tmdbAnimeMedia({
      id: entry.tmdbId,
      title: entry.title,
      poster_path: entry.poster_path,
      release_date: entry.year,
      vote_average: entry.vote_average,
      media_type: entry.type
    }, entry.type || "tv", entry.id)));
    const recommendationHistory = history.filter((entry) => entry.tmdbId && ["tv", "movie"].includes(entry.type));
    const recommendationResults = await Promise.allSettled(recommendationHistory.map(async (entry) => {
        const data = await api(`/${entry.type}/${entry.tmdbId}/recommendations`, { page: 1 });
        return (data.results || []).filter(isJapaneseAnimation)
          .map((item) => normalizeAnime(tmdbAnimeMedia({ ...item, media_type: entry.type }, entry.type)));
      }));
    const recommendationRows = recommendationResults.flatMap((result, index) => {
      if (result.status === "rejected") {
        console.warn("TMDB anime recommendations are unavailable.", result.reason);
        return [];
      }
      const watched = recommendationHistory[index];
      return result.value.length
        ? [animeRowMarkup(`Because You Watched ${watched?.title || "Anime"}`, result.value, { eyebrow: "TMDB TITLE RECOMMENDATIONS" })]
        : [];
    });
    const now = new Date();
    const thisYear = String(now.getFullYear());
    const currentSeason = ["Winter", "Spring", "Summer", "Fall"][Math.floor(now.getMonth() / 3)];
    const thisSeason = items.filter((item) => {
      const release = item.release_date || "";
      const month = Number(release.slice(5, 7));
      return String(yearOf(item)) === thisYear && Math.ceil(month / 3) === Math.floor(now.getMonth() / 3) + 1;
    });
    const popcorn = items.filter((item) => (item.genreIds || []).some((id) => [28, 12, 10759].includes(id)));
    const rows = [
      animeRowMarkup("Continue Watching", continueItems, {
        eyebrow: "PICK UP WHERE YOU LEFT OFF",
        playbackById,
        emptyMessage: "Anime playback started on this device will appear here."
      }),
      animeRowMarkup("Your Next Watch", byPopularity, { eyebrow: "A QUICK START" }),
      animeRowMarkup("Trending Anime", byPopularity, { eyebrow: "JAPANESE ANIMATION ON TMDB" }),
      animeRowMarkup("Top Airing", airing, { eyebrow: "CURRENTLY RELEASING", emptyMessage: "TMDB has no matching currently airing titles right now." }),
      animeRowMarkup("Recently Added", byRelease, { eyebrow: "LATEST RELEASE DATES" }),
      animeRowMarkup("Popular This Season", thisSeason, { eyebrow: `${currentSeason} ${thisYear}` }),
      animeRowMarkup("Upcoming Anime", [], { eyebrow: "UPCOMING", emptyMessage: "AniList airing and upcoming metadata is unavailable while AniList is down." }),
      animeRowMarkup("Top Rated Anime", [...items].sort((left, right) => Number(right.vote_average || 0) - Number(left.vote_average || 0)), { eyebrow: "TMDB COMMUNITY SCORES" }),
      animeRowMarkup("Most Popular Anime", byPopularity, { eyebrow: "TMDB POPULARITY" }),
      animeRowMarkup("Perfect Popcorn Anime", popcorn, { eyebrow: "ACTION & ADVENTURE PICKS" }),
      animeRowMarkup("Based on Manga", [], { eyebrow: "MANGA ADAPTATIONS", emptyMessage: "TMDB does not provide AniList's source-material classification." }),
      ...recommendationRows
    ];
    page.innerHTML = `${heroItems.length ? heroMarkup(heroItems[0]) : ""}${animeToolsMarkup()}${animeFallbackNotice(`AniList failed: ${anilistError.message || "request unavailable"}.`)}${rows.join("")}<p class="anime-attribution">Anime metadata fallback provided by <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">TMDB</a>.</p>`;
    if (!heroItems.length) page.insertAdjacentHTML("afterbegin", '<section class="anime-empty-hero"><span class="eyebrow">ANIME MODE</span><h1>Your next world awaits.</h1><p>Explore Japanese animation listings from TMDB.</p></section>');
    bindHero();
    scheduleHeroAutoplay();
  } catch (error) {
    page.innerHTML = `<section class="empty-state anime-fallback-error"><h2>AniList and TMDB metadata are unavailable</h2><p>AniList: ${escapeHtml(anilistError.message || "request unavailable")}</p><p>TMDB: ${escapeHtml(error.message || "The fallback request failed.")}</p><button class="button button-outline" data-action="anime-retry">Try again</button></section>`;
  }
}

async function renderAnimeHome() {
  closeSearchSuggestions();
  stopHeroAutoplay();
  setActiveNav("home");
  page.innerHTML = `<div class="hero-skeleton"></div><div class="anime-home-skeleton">${skeletonCards(6)}</div>`;
  const date = new Date();
  const season = ["WINTER", "SPRING", "SUMMER", "FALL"][Math.floor(date.getMonth() / 3)];
  const history = readAnimePlaybackHistory().slice(0, 3);
  const seedVariables = history.map((_, index) => `$seed${index}: Int`).join(", ");
  const recommendationsQuery = history.map((_, index) => `because${index}: Media(id: $seed${index}, type: ANIME) {
    recommendations(perPage: 6, sort: RATING_DESC) { nodes { mediaRecommendation { ${animeQueryFields()} } } }
  }`).join("\n");
  const query = `query ($season: MediaSeason!, $year: Int!${seedVariables ? `, ${seedVariables}` : ""}) {
    latest: Page(page: 1, perPage: 6) { media(type: ANIME, season: $season, seasonYear: $year, sort: TRENDING_DESC, isAdult: false) { ${animeQueryFields()} } }
    trending: Page(page: 1, perPage: 10) { media(type: ANIME, sort: TRENDING_DESC, isAdult: false) { ${animeQueryFields()} } }
    airing: Page(page: 1, perPage: 10) { media(type: ANIME, status: RELEASING, sort: POPULARITY_DESC, isAdult: false) { ${animeQueryFields()} } }
    recentlyAdded: Page(page: 1, perPage: 10) { media(type: ANIME, sort: ID_DESC, isAdult: false) { ${animeQueryFields()} } }
    seasonal: Page(page: 1, perPage: 10) { media(type: ANIME, season: $season, seasonYear: $year, sort: POPULARITY_DESC, isAdult: false) { ${animeQueryFields()} } }
    upcoming: Page(page: 1, perPage: 10) { media(type: ANIME, status: NOT_YET_RELEASED, sort: POPULARITY_DESC, isAdult: false) { ${animeQueryFields()} } }
    topRated: Page(page: 1, perPage: 10) { media(type: ANIME, sort: SCORE_DESC, isAdult: false) { ${animeQueryFields()} } }
    mostPopular: Page(page: 1, perPage: 10) { media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) { ${animeQueryFields()} } }
    popcorn: Page(page: 1, perPage: 10) { media(type: ANIME, genre: "Action", sort: TRENDING_DESC, isAdult: false) { ${animeQueryFields()} } }
    manga: Page(page: 1, perPage: 10) { media(type: ANIME, source: MANGA, sort: POPULARITY_DESC, isAdult: false) { ${animeQueryFields()} } }
    ${recommendationsQuery}
  }`;
  try {
    const variables = { season, year: date.getFullYear() };
    history.forEach((entry, index) => { variables[`seed${index}`] = Number(entry.id); });
    const data = await anilistGraphql(query, variables);
    const latest = (data.latest?.media || []).map(normalizeAnime);
    const trending = (data.trending?.media || []).map(normalizeAnime);
    const airing = (data.airing?.media || []).map(normalizeAnime);
    const recentlyAdded = (data.recentlyAdded?.media || []).map(normalizeAnime);
    const seasonal = (data.seasonal?.media || []).map(normalizeAnime);
    const upcoming = (data.upcoming?.media || []).map(normalizeAnime);
    const topRated = (data.topRated?.media || []).map(normalizeAnime);
    const mostPopular = (data.mostPopular?.media || []).map(normalizeAnime);
    const popcorn = (data.popcorn?.media || []).map(normalizeAnime);
    const manga = (data.manga?.media || []).map(normalizeAnime);
    heroItems = (latest.length ? latest : trending).filter((item) => item.backdrop_path).slice(0, 5);
    heroIndex = 0;
    const playbackById = new Map(history.map((item) => [String(item.id), item]));
    const continueItems = history.filter((item) => item.title && item.poster_path).map((item) => ({
      ...normalizeAnime({ id: item.id, title: { english: item.title }, coverImage: { extraLarge: item.poster_path }, seasonYear: Number(item.year) || null, averageScore: Number(item.vote_average || 0) * 10 }),
      id: item.id
    }));
    const rows = [
      animeRowMarkup("Continue Watching", continueItems, { eyebrow: "PICK UP WHERE YOU LEFT OFF", playbackById, emptyMessage: "Anime you start will be saved here on this device." }),
      animeRowMarkup("Your Next Watch", trending, { eyebrow: "A QUICK START" }),
      animeRowMarkup("Trending Anime", trending, { eyebrow: "TRENDING ON ANILIST" }),
      animeRowMarkup("Top Airing", airing, { eyebrow: "CURRENTLY RELEASING" }),
      animeRowMarkup("Recently Added", recentlyAdded, { eyebrow: "RECENTLY INDEXED" }),
      animeRowMarkup("Popular This Season", seasonal, { eyebrow: `${season} ${date.getFullYear()}` }),
      animeRowMarkup("Upcoming Anime", upcoming, { eyebrow: "NOT YET RELEASED" }),
      animeRowMarkup("Top Rated Anime", topRated, { eyebrow: "COMMUNITY SCORES" }),
      animeRowMarkup("Most Popular Anime", mostPopular, { eyebrow: "ALL-TIME POPULARITY" }),
      animeRowMarkup("Perfect Popcorn Anime", popcorn, { eyebrow: "ACTION PICKS" }),
      animeRowMarkup("Based on Manga", manga, { eyebrow: "MANGA ADAPTATIONS" })
    ];
    history.forEach((entry, index) => {
      const recommendations = (data[`because${index}`]?.recommendations?.nodes || [])
        .map((node) => node.mediaRecommendation)
        .filter((item) => item && !history.some((watched) => String(watched.id) === String(item.id)))
        .map(normalizeAnime);
      if (recommendations.length) rows.push(animeRowMarkup(`Because You Watched ${entry.title}`, recommendations, { eyebrow: "ANILIST COMMUNITY RECOMMENDATIONS" }));
    });
    page.innerHTML = `${heroItems.length ? heroMarkup(heroItems[0]) : ""}${animeToolsMarkup()}${rows.join("")}<p class="anime-personalization-note">Recommendations use AniList community data and your playback history saved on this device. No cross-user profile is inferred.</p><p class="anime-attribution">Anime metadata provided by <a href="https://anilist.co/" target="_blank" rel="noopener noreferrer">AniList</a>.</p>`;
    if (!heroItems.length) page.insertAdjacentHTML("afterbegin", '<section class="anime-empty-hero"><span class="eyebrow">ANIME MODE</span><h1>Your next world awaits.</h1><p>Explore anime series and films curated from AniList.</p></section>');
    bindHero();
    scheduleHeroAutoplay();
  } catch (error) {
    if (isAniListUnavailable(error)) await renderAnimeHomeFromTmdb(error);
    else setError(error);
  }
}

async function renderAnimeSearch(query, filters = {}) {
  const category = ANIME_CATEGORIES.find((entry) => entry.slug === filters.category || entry.slug === filters.genre) || null;
  setActiveNav(category ? "anime-categories" : "");
  searchInput.value = query;
  const searchedCategory = findAnimeCategory(query);
  const selectedCategory = category || (!filters.genre && !filters.tag ? searchedCategory : null);
  const genre = category?.genre || filters.genre || selectedCategory?.genre || null;
  const tag = category?.tag || filters.tag || selectedCategory?.tag || null;
  const categoryOnlySearch = !category && !filters.genre && !filters.tag && Boolean(searchedCategory);
  const titleQuery = query && !categoryOnlySearch ? query : "";
  const status = filters.status === "ongoing" ? "RELEASING" : filters.status === "completed" ? "FINISHED" : null;
  const year = /^\d{4}$/.test(filters.year || "") ? Number(filters.year) : null;
  const minScore = /^\d{1,3}$/.test(filters.rating || "") ? Number(filters.rating) : null;
  const studio = String(filters.studio || "").trim().toLocaleLowerCase();
  const hasFilters = Boolean(category || genre || tag || status || year || minScore || studio);
  const searchArgs = titleQuery ? "search: $search, sort: SEARCH_MATCH" : "sort: POPULARITY_DESC";
  const characterQuery = titleQuery
    ? `characterMatches: Character(search: $search) { media(type: ANIME, sort: [POPULARITY_DESC], page: 1, perPage: 20) { nodes { ${animeQueryFields()} } } }`
    : "";
  const studioQuery = studio
    ? `studioMatches: Studio(search: $studio) { media(sort: [POPULARITY_DESC], page: 1, perPage: 50) { nodes { ${animeQueryFields()} } } }`
    : "";
  const searchVariable = titleQuery ? "$search: String, " : "";
  const scoreVariable = minScore == null ? "" : ", $minScore: Int";
  const scoreArgument = minScore == null ? "" : ", averageScore_greater: $minScore";
  const studioVariable = studio ? ", $studio: String" : "";
  const request = `query (${searchVariable}$genre: String, $tag: String, $status: MediaStatus, $year: Int${scoreVariable}${studioVariable}) {
    titleMatches: Page(page: 1, perPage: 50) {
      pageInfo { total }
      media(type: ANIME, ${searchArgs}, genre: $genre, tag: $tag, status: $status, seasonYear: $year${scoreArgument}, isAdult: false) { ${animeQueryFields()} }
    }
    ${characterQuery}
    ${studioQuery}
  }`;
  page.innerHTML = `<section class="listing-page anime-search-page"><header class="listing-heading search-heading"><span class="eyebrow">ANIME DISCOVERY</span><h1>${category ? escapeHtml(category.name) : "Smart search"}<span class="heading-period">.</span></h1><p>Search AniList titles, alternate names, characters, or genres, then narrow by studio, year, score, and status.</p></header>
    <form class="anime-filter-form" id="anime-filter-form">
      <input type="hidden" name="q" value="${escapeHtml(query)}">
      <label>Genre or category<select name="genre"><option value="">All genres</option>${ANIME_CATEGORIES.map((entry) => `<option value="${entry.slug}" ${selectedCategory?.slug === entry.slug ? "selected" : ""}>${escapeHtml(entry.name)}</option>`).join("")}</select></label>
      <label>Release year<select name="year"><option value="">Any year</option>${Array.from({ length: new Date().getFullYear() - 1949 }, (_, index) => new Date().getFullYear() - index).map((value) => `<option value="${value}" ${String(year || "") === String(value) ? "selected" : ""}>${value}</option>`).join("")}</select></label>
      <label>Studio<input name="studio" type="search" value="${escapeHtml(filters.studio || "")}" placeholder="e.g. Studio Ghibli" autocomplete="off"></label>
      <label>Minimum score<select name="rating"><option value="">Any score</option>${[60, 70, 80, 90].map((value) => `<option value="${value}" ${String(minScore || "") === String(value) ? "selected" : ""}>${(value / 10).toFixed(1)}+</option>`).join("")}</select></label>
      <label>Status<select name="status"><option value="">Any status</option><option value="ongoing" ${status === "RELEASING" ? "selected" : ""}>Ongoing</option><option value="completed" ${status === "FINISHED" ? "selected" : ""}>Completed</option></select></label>
      <button class="button button-primary" type="submit">Apply filters</button>
    </form>
    <div id="anime-search-results" aria-live="polite">${query || hasFilters ? `<div class="listing-grid">${skeletonCards(6)}</div>` : '<div class="empty-state"><h2>Find your next anime</h2><p>Use the header search for a title, character, or genre, or choose filters above.</p></div>'}</div>
  </section>`;
  if (!query && !hasFilters) return;
  try {
    const data = await anilistGraphql(request, { search: query, genre, tag, status, year, minScore, studio: studio || null });
    const mediaResults = [
      ...(data.titleMatches?.media || []),
      ...(data.characterMatches?.media?.nodes || []),
      ...(data.studioMatches?.media?.nodes || [])
    ];
    const results = [...new Map(mediaResults.filter((item) => item?.id).map((item) => [String(item.id), item])).values()]
      .filter((item) => (!status || item.status === status)
        && (!year || Number(item.seasonYear || item.startDate?.year) === year)
        && (minScore == null || Number(item.averageScore || 0) >= minScore)
        && (!genre || (item.genres || []).includes(genre))
        && (!tag || (item.tags || []).some((entry) => entry.name === tag))
        && (!studio || (item.studios?.nodes || []).some((entry) => entry.name.toLocaleLowerCase().includes(studio))))
      .map(normalizeAnime)
      .sort((left, right) => titleQuery ? animeFuzzyScore(left, query) - animeFuzzyScore(right, query) : 0);
    const resultsRoot = document.querySelector("#anime-search-results");
    if (!resultsRoot) return;
    resultsRoot.innerHTML = results.length
      ? `<p class="anime-search-count">${results.length} results${query ? ` for “${escapeHtml(query)}”` : ""}${selectedCategory ? ` in ${escapeHtml(selectedCategory.name)}` : ""}. AniList search results are ranked by title similarity.</p><div class="listing-grid">${results.map((item) => animeCardMarkup(item)).join("")}</div>`
      : '<div class="empty-state"><span>⌕</span><h2>Nothing came up</h2><p>Try a different title or broaden your filters.</p></div>';
  } catch (error) {
    const resultsRoot = document.querySelector("#anime-search-results");
    if (isAniListUnavailable(error)) {
      await renderAnimeSearchFromTmdb(resultsRoot, query, filters, category, selectedCategory, error);
    } else if (resultsRoot) {
      resultsRoot.innerHTML = `<div class="empty-state"><h2>Search unavailable</h2><p>${escapeHtml(error.message || "AniList could not load search results.")}</p></div>`;
    }
  }
}

async function renderAnimeSearchFromTmdb(resultsRoot, query, filters, category, selectedCategory, anilistError) {
  if (!resultsRoot) return;
  try {
    const results = await fetchTmdbAnimeSearchResults(query, filters, category || selectedCategory);
    const activeCategory = category || selectedCategory;
    const unsupportedCategory = activeCategory?.tag || (activeCategory && !tmdbGenreId(activeCategory, "tv") && !tmdbGenreId(activeCategory, "movie"));
    const limitations = [
      "TMDB title search cannot search AniList characters or alternate titles.",
      unsupportedCategory
        ? `${activeCategory.name} is not represented by a TMDB genre and cannot be verified in this fallback.`
        : ""
    ].filter(Boolean).join(" ");
    resultsRoot.innerHTML = `${animeFallbackNotice(`AniList failed: ${anilistError.message || "request unavailable"}. ${limitations}`)}${results.length
      ? `<p class="anime-search-count">${results.length} Japanese animation results${query ? ` for “${escapeHtml(query)}”` : ""}${selectedCategory ? ` in ${escapeHtml(selectedCategory.name)}` : ""}. Results and filters use TMDB metadata.</p><div class="listing-grid">${results.map((item) => animeCardMarkup(item)).join("")}</div>`
      : '<div class="empty-state"><h2>No matching anime listings</h2><p>TMDB has no Japanese animation results for these search terms and filters. Try a broader title or remove filters.</p></div>'}`;
  } catch (error) {
    resultsRoot.innerHTML = `<div class="empty-state anime-fallback-error"><h2>AniList and TMDB search are unavailable</h2><p>AniList: ${escapeHtml(anilistError.message || "request unavailable")}</p><p>TMDB: ${escapeHtml(error.message || "The fallback request failed.")}</p></div>`;
  }
}

function renderAnimeCategories() {
  setActiveNav("anime-categories");
  page.innerHTML = `<section class="listing-page anime-categories-page"><header class="listing-heading"><span class="eyebrow">ANILIST CATEGORIES</span><h1>Browse by genre<span class="heading-period">.</span></h1><p>Choose a category to explore matching anime from AniList.</p></header>
    <div class="anime-category-grid">${ANIME_CATEGORIES.map((category) => `<article class="anime-category-card"><a href="#/anime/category/${category.slug}"><span class="eyebrow">${category.tag ? "TAG" : "GENRE"}</span><h2>${escapeHtml(category.name)}</h2><span>Explore anime ${icon("chevron")}</span></a><button type="button" class="anime-category-share" data-action="share-anime-category" data-category="${category.slug}" data-title="${escapeHtml(category.name)}">Share category</button></article>`).join("")}</div>
  </section>`;
}

function renderAnimeCategory(slug) {
  const category = ANIME_CATEGORIES.find((entry) => entry.slug === slug);
  if (!category) {
    renderNotFound();
    return;
  }
  renderAnimeSearch("", { category: category.slug });
}

async function renderAnimeSchedule() {
  setActiveNav("anime-schedule");
  setLoading("Loading the AniList airing schedule...");
  const query = `query {
    Page(page: 1, perPage: 100) {
      airingSchedules(notYetAired: true, sort: TIME) {
        id airingAt timeUntilAiring episode
        media { id title { english romaji native } coverImage { large extraLarge } format status episodes seasonYear averageScore popularity genres }
      }
    }
  }`;
  try {
    const data = await anilistGraphql(query);
    const schedules = (data.Page?.airingSchedules || []).filter((entry) => entry.media && entry.airingAt)
      .sort((left, right) => left.airingAt - right.airingAt);
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "local timezone";
    const groups = new Map();
    schedules.forEach((entry) => {
      const date = new Date(entry.airingAt * 1000);
      const key = date.toLocaleDateString();
      if (!groups.has(key)) groups.set(key, { date, entries: [] });
      groups.get(key).entries.push(entry);
    });
    page.innerHTML = `<section class="listing-page anime-schedule-page"><header class="listing-heading"><span class="eyebrow">ANILIST AIRING DATA</span><h1>Simulcast schedule<span class="heading-period">.</span></h1><p>Upcoming episode times shown in your device timezone: <strong>${escapeHtml(timezone)}</strong>.</p></header>
      ${groups.size ? [...groups.values()].map(({ date, entries }) => `<section class="anime-schedule-day"><h2>${escapeHtml(date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }))}</h2><div class="anime-schedule-list">${entries.map((entry) => {
        const media = normalizeAnime(entry.media);
        const time = new Date(entry.airingAt * 1000);
        const detailHref = animeDetailHash(media.id, { title: media.title });
        return `<article class="anime-airing-card"><a href="${detailHref}" class="anime-airing-poster">${media.poster_path ? `<img src="${escapeHtml(media.poster_path)}" alt="" loading="lazy" decoding="async">` : ""}</a><div><span class="eyebrow">EPISODE ${Number(entry.episode)}</span><h3><a href="${detailHref}">${escapeHtml(media.title)}</a></h3><p>${escapeHtml(time.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }))} · ${escapeHtml(media.format || "Anime")}</p></div></article>`;
      }).join("")}</div></section>`).join("") : '<div class="empty-state"><h2>No upcoming episodes found</h2><p>AniList has not returned upcoming airing entries right now.</p></div>'}
      <p class="anime-attribution">Schedule data provided by <a href="https://anilist.co/" target="_blank" rel="noopener noreferrer">AniList</a>.</p></section>`;
  } catch (error) {
    if (isAniListUnavailable(error)) {
      page.innerHTML = `${animeFallbackNotice("TMDB does not provide AniList's weekly episode schedule, so schedule data cannot be substituted.")}<section class="listing-page anime-schedule-page"><div class="empty-state"><h2>Airing schedule unavailable</h2><p>Try Anime search or discovery while AniList is unavailable.</p><a class="button button-outline" href="#/anime/search">Search anime</a></div></section>`;
    } else setError(error);
  }
}

async function surpriseMeWithAnime() {
  showToast("Finding an anime from AniList...");
  const query = `query ($page: Int!) {
    Page(page: $page, perPage: 25) {
      pageInfo { lastPage }
      media(type: ANIME, sort: TRENDING_DESC, isAdult: false) { ${animeQueryFields()} }
    }
  }`;
  try {
    const firstPage = await anilistGraphql(query, { page: 1 });
    const lastPage = Math.max(1, Number(firstPage.Page?.pageInfo?.lastPage || 1));
    const pageNumber = Math.floor(Math.random() * lastPage) + 1;
    const data = pageNumber === 1 ? firstPage : await anilistGraphql(query, { page: pageNumber });
    const choices = data.Page?.media || [];
    if (!choices.length) throw new Error("AniList has no random picks available right now.");
    const pick = normalizeAnime(choices[Math.floor(Math.random() * choices.length)]);
    window.location.hash = animeDetailHash(pick.id, { title: pick.title });
    showToast(`Surprise pick: ${pick.title}`);
  } catch (error) {
    if (!isAniListUnavailable(error)) {
      showToast(error.message || "Couldn't find an anime suggestion. Try again.");
      return;
    }
    try {
      const choices = await fetchTmdbAnimeSearchResults("", {});
      if (!choices.length) throw new Error("TMDB returned no Japanese animation listings.");
      const pick = choices[Math.floor(Math.random() * choices.length)];
      window.location.hash = animeDetailHash(pick.id, { title: pick.title, source: "tmdb", tmdbId: pick.tmdbId, playerType: pick.tmdbType });
      showToast(`TMDB metadata pick: ${pick.title}`);
    } catch (fallbackError) {
      showToast(`AniList failed: ${error.message || "request unavailable"}. TMDB fallback failed: ${fallbackError.message || "request unavailable"}.`);
    }
  }
}

async function renderAnimeSharedList(idsValue) {
  setActiveNav("");
  const ids = [...new Set(String(idsValue || "").split(",").map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))].slice(0, 30);
  if (!ids.length) {
    page.innerHTML = '<section class="listing-page"><div class="empty-state"><h2>Shared anime list</h2><p>This link does not contain any anime titles.</p></div></section>';
    return;
  }
  setLoading("Loading shared anime titles...");
  const query = `query ($ids: [Int]) { Page(page: 1, perPage: 30) { media(id_in: $ids, type: ANIME, isAdult: false) { ${animeQueryFields()} } } }`;
  try {
    const data = await anilistGraphql(query, { ids });
    const items = (data.Page?.media || []).map(normalizeAnime);
    page.innerHTML = `<section class="listing-page anime-shared-list"><header class="listing-heading"><span class="eyebrow">SHARED FROM PRYPLAY</span><h1>Anime watchlist<span class="heading-period">.</span></h1><p>This link shares public anime titles only; it does not expose private AniList account data.</p></header>${items.length ? `<div class="listing-grid">${items.map((item) => animeCardMarkup(item)).join("")}</div>` : '<div class="empty-state"><h2>No titles available</h2><p>AniList did not return these anime IDs.</p></div>'}</section>`;
  } catch (error) {
    if (isAniListUnavailable(error)) {
      page.innerHTML = `${animeFallbackNotice("This share link contains AniList IDs, which TMDB cannot resolve without title metadata.")}<section class="listing-page anime-shared-list"><div class="empty-state"><h2>Shared list unavailable</h2><p>Open Anime search and find titles by name while AniList is unavailable.</p><a class="button button-outline" href="#/anime/search">Search anime</a></div></section>`;
    } else setError(error);
  }
}

async function renderAnimeLibrary(statusFilter = "") {
  setActiveNav("anime-library");
  setLoading("Loading your anime library...");
  let account = null;
  let accountError = "";
  let remoteEntries = [];
  try {
    account = await fetchAniListAccount();
    animeAccount = account;
    if (account) remoteEntries = await fetchAniListWatchlist(account.id);
  } catch (error) {
    animeAccount = null;
    accountError = error.message || "AniList account sync is unavailable.";
  }
  if (!window.location.hash.startsWith("#/anime/library")) return;

  const entries = new Map(readAnimeWatchlist().map((entry) => [String(entry.id), entry]));
  remoteEntries.forEach((entry) => {
    const localEntry = entries.get(String(entry.id));
    if (!localEntry) {
      saveAnimeWatchlistEntry(entry);
      entries.set(String(entry.id), { ...entry, synced: true });
    } else {
      entries.set(String(entry.id), { ...entry, ...localEntry, synced: true });
    }
  });
  const allEntries = [...entries.values()].sort((left, right) => Number(right.updatedAt || 0) - Number(left.updatedAt || 0));
  const visibleEntries = statusFilter
    ? allEntries.filter((entry) => entry.status === statusFilter)
    : allEntries;
  const statusOptions = [
    ["", "All statuses"],
    ["PLANNING", "Plan to Watch"],
    ["CURRENT", "Watching"],
    ["COMPLETED", "Completed"],
    ["DROPPED", "Dropped"],
    ["PAUSED", "On Hold"]
  ];
  const accountMarkup = account
    ? `<div class="anime-account-card"><span class="eyebrow">ANILIST CONNECTED</span><strong>${escapeHtml(account.name || "AniList user")}</strong><p>Watchlist changes can sync to this AniList account.</p><button class="button button-outline" data-action="anime-disconnect">Disconnect AniList</button></div>`
    : `<div class="anime-account-card"><span class="eyebrow">DEVICE-ONLY WATCHLIST</span><p>${accountError ? escapeHtml(accountError) : "Your statuses are saved in this browser. Connect AniList to sync them with your account."}</p><a class="button button-outline" href="/api/anilist/auth">Connect AniList</a></div>`;
  const cards = visibleEntries.map((entry) => {
    const anime = normalizeAnime({
      id: entry.id,
      title: { english: entry.title },
      coverImage: { extraLarge: entry.poster_path },
      seasonYear: Number(entry.year) || null,
      averageScore: Number(entry.vote_average || 0) * 10,
      format: entry.format
    });
    return `<article class="anime-library-entry">${animeCardMarkup(anime)}<span class="anime-status-chip">${escapeHtml(animeStatusLabel(entry.status))}</span>${entry.score ? `<span class="anime-personal-score">Your score: ${Number(entry.score)}</span>` : ""}<button class="anime-remove-entry" data-action="remove-anime-watchlist" data-id="${escapeHtml(entry.id)}">Remove from list</button></article>`;
  }).join("");
  page.innerHTML = `<section class="listing-page anime-library-page"><header class="listing-heading"><span class="eyebrow">YOUR ANIME</span><h1>My anime<span class="heading-period">.</span></h1><p>Manage your five AniList-compatible statuses. Device-only entries stay in this browser until synced.</p></header>
    ${accountMarkup}${accountError && account ? `<p class="anime-account-warning">${escapeHtml(accountError)}</p>` : ""}
    <div class="anime-library-actions"><label for="anime-library-status">Filter by status</label><select id="anime-library-status">${statusOptions.map(([value, label]) => `<option value="${value}" ${statusFilter === value ? "selected" : ""}>${label}</option>`).join("")}</select><a class="button button-outline" href="#/anime/stats">Viewing stats</a><button class="button button-outline" data-action="anime-share-watchlist">Share watchlist</button></div>
    ${cards ? `<div class="listing-grid">${cards}</div>` : `<div class="empty-state"><h2>${statusFilter ? `No titles marked ${escapeHtml(animeStatusLabel(statusFilter))}` : "Your anime list is empty"}</h2><p>Open an anime title to choose Plan to Watch, Watching, Completed, Dropped, or On Hold.</p></div>`}
    <p class="anime-personalization-note">Local statuses and AniList account sync are separate storage paths. Connect AniList to synchronize changes.</p></section>`;
}

function renderAnimeStats() {
  setActiveNav("anime-library");
  const events = readAnimePlayEvents();
  const watchlist = readAnimeWatchlist();
  const favorites = readAnimeFavorites();
  const episodeStarts = events.filter((event) => event.format !== "MOVIE").length;
  const estimatedMinutes = events.reduce((total, event) => total + (Number(event.duration) || 0), 0);
  const currentlyWatching = watchlist.filter((entry) => entry.status === "CURRENT").length;
  const completed = watchlist.filter((entry) => entry.status === "COMPLETED").length;
  page.innerHTML = `<section class="listing-page anime-stats-page"><header class="listing-heading"><span class="eyebrow">ON THIS DEVICE</span><h1>Anime statistics<span class="heading-period">.</span></h1><p>Based on your locally saved list and player launch history.</p></header>
    <div class="anime-stats-grid">
      <article><span class="eyebrow">EPISODE STARTS</span><strong>${episodeStarts}</strong><p>Player launches, not confirmed completed episodes.</p></article>
      <article><span class="eyebrow">ESTIMATED TIME</span><strong>${estimatedMinutes ? `${Math.floor(estimatedMinutes / 60)}h ${estimatedMinutes % 60}m` : "—"}</strong><p>Sum of AniList episode durations for recorded launches; not measured playback.</p></article>
      <article><span class="eyebrow">COMPLETED</span><strong>${completed}</strong><p>Titles marked Completed in the device watchlist.</p></article>
      <article><span class="eyebrow">WATCHING</span><strong>${currentlyWatching}</strong><p>Titles marked Watching in the device watchlist.</p></article>
      <article><span class="eyebrow">FAVORITES</span><strong>${favorites.length}</strong><p>Anime favorites saved on this device.</p></article>
    </div><a class="button button-outline" href="#/anime/library">${icon("back")} Back to My anime</a></section>`;
}

async function suggestMovie() {
  if (!apiKey) {
    showToast("Add a TMDB API key in settings to get a live suggestion.");
    openSettings();
    return;
  }
  const result = document.querySelector("#suggestion-result");
  if (!result) return;
  result.innerHTML = '<span class="suggestion-loading"><span class="loader"></span> Finding your next favorite...</span>';
  try {
    const randomPage = Math.floor(Math.random() * 10) + 1;
    const data = await api("/movie/popular", { page: randomPage });
    const choices = (data.results || []).filter((item) => item.poster_path && item.vote_average >= 6);
    if (!choices.length) throw new Error("No movie suggestions are available right now. Try again.");
    const movie = choices[Math.floor(Math.random() * choices.length)];
    result.innerHTML = `<article class="suggestion-card"><img ${responsiveImageAttrs(movie.poster_path, "(max-width: 760px) 73px, 89px", ["w92", "w185", "w342"])} alt="" loading="lazy" decoding="async">${comingSoonMarkup(movie, "movie")}<div class="suggestion-copy"><span class="eyebrow">TONIGHT'S PICK</span><h3>${escapeHtml(titleOf(movie))}</h3><p>${escapeHtml(yearOf(movie))} <span>·</span> <span class="rating">${icon("star")} ${Number(movie.vote_average || 0).toFixed(1)}</span></p><p class="suggestion-overview">${escapeHtml(movie.overview || "A popular pick from TMDB.")}</p><div class="suggestion-actions"><button class="button button-primary" data-action="play" data-type="movie" data-id="${movie.id}" data-title="${escapeHtml(titleOf(movie))}" data-poster="${escapeHtml(movie.poster_path || "")}" data-year="${escapeHtml(yearOf(movie))}" data-rating="${Number(movie.vote_average || 0)}">${icon("play")} Watch now</button><button class="button button-glass" data-action="details" data-type="movie" data-id="${movie.id}">More info</button></div></div><button class="suggestion-again" data-action="suggest-movie" aria-label="Suggest another movie">↻</button></article>`;
  } catch (error) {
    result.innerHTML = `<p class="suggestion-error">${escapeHtml(error.message || "Couldn't find a suggestion. Please try again.")}</p>`;
  }
}

function heroMarkup(item) {
  heroIndex = Math.max(0, heroItems.indexOf(item));
  return `<section class="hero" aria-roledescription="carousel" aria-label="Featured titles">
    <img class="hero-backdrop is-active" ${responsiveImageAttrs(item.backdrop_path, "100vw", ["w780", "w1280"])} alt="" fetchpriority="high" loading="eager" decoding="async">
    <img class="hero-backdrop" alt="" aria-hidden="true">
    ${comingSoonMarkup(item, typeOf(item))}
    <div class="hero-vignette"></div>
    ${heroContentMarkup(item)}
    ${heroControlsMarkup()}
  </section>`;
}

function heroContentMarkup(item) {
  const kind = typeOf(item);
  const title = titleOf(item);
  if (kind === "anime") {
    const metadata = `data-source="${escapeHtml(item.animeSource || "")}" data-tmdb-id="${escapeHtml(item.tmdbId || "")}" data-player-type="${escapeHtml(item.tmdbType || (item.format === "MOVIE" ? "movie" : "tv"))}" data-title="${escapeHtml(title)}" data-poster="${escapeHtml(item.poster_path || "")}" data-year="${escapeHtml(yearOf(item))}" data-rating="${Number(item.vote_average || 0)}" data-duration="${Number(item.duration || 0)}"`;
    return `<div class="hero-content" aria-live="polite" aria-atomic="true">
      <span class="hero-kicker"><span class="live-dot"></span> LATEST ANIME <span class="kicker-divider">/</span> FEATURED</span>
      <h1>${escapeHtml(title)}</h1><div class="hero-facts"><span class="rating">${icon("star")} ${Number(item.vote_average || 0).toFixed(1)}</span><span>${escapeHtml(yearOf(item))}</span><span class="fact-pill">Anime</span>${item.episodes ? `<span>${Number(item.episodes)} Episodes</span>` : ""}</div>
      <p>${escapeHtml(item.overview || "A story worth settling in for.")}</p>
      <div class="hero-actions"><button class="button button-primary" data-action="watch-anime" data-id="${item.id}" ${metadata} data-format="${escapeHtml(item.format || "TV")}">${icon("play")} Watch now</button><button class="button button-glass" data-action="anime-details" data-id="${item.id}" ${metadata}>${icon("info")} More info</button></div>
    </div>`;
  }
  return `<div class="hero-content" aria-live="polite" aria-atomic="true">
    <span class="hero-kicker"><span class="live-dot"></span> THIS WEEK'S PICK <span class="kicker-divider">/</span> ${kind === "tv" ? "SERIES" : "FILM"}</span>
    <h1>${escapeHtml(title)}</h1><div class="hero-facts"><span class="rating">${icon("star")} ${Number(item.vote_average || 0).toFixed(1)}</span><span>${escapeHtml(yearOf(item))}</span><span class="fact-pill">${kind === "tv" ? "Series" : "Movie"}</span></div>
    <p>${escapeHtml(item.overview || "A story worth settling in for.")}</p>
    <div class="hero-actions"><button class="button button-primary" data-action="play" data-type="${kind}" data-id="${item.id}" data-title="${escapeHtml(title)}" data-poster="${escapeHtml(item.poster_path || "")}" data-year="${escapeHtml(yearOf(item))}" data-rating="${Number(item.vote_average || 0)}">${icon("play")} Watch now</button><button class="button button-glass" data-action="details" data-type="${kind}" data-id="${item.id}">${icon("info")} More info</button></div>
  </div>`;
}

function heroControlsMarkup() {
  if (heroItems.length < 2) return "";
  return `<button class="hero-arrow hero-arrow-prev" data-action="hero-prev" aria-label="Previous featured title">${icon("back")}</button>
    <button class="hero-arrow hero-arrow-next" data-action="hero-next" aria-label="Next featured title">${icon("chevron")}</button>
    <div class="hero-pagination" aria-label="Choose featured title">${heroItems.map((_, index) => `<button class="hero-dot ${index === heroIndex ? "selected" : ""}" data-hero="${index}" aria-label="Show featured title ${index + 1}" aria-current="${index === heroIndex ? "true" : "false"}"></button>`).join("")}</div>`;
}

function bindHero() {
  const hero = document.querySelector(".hero");
  if (!hero) return;
  hero.addEventListener("pointerenter", pauseHeroAutoplay);
  hero.addEventListener("pointerleave", resumeHeroAutoplay);
  hero.addEventListener("focusin", pauseHeroAutoplay);
  hero.addEventListener("focusout", (event) => {
    if (!hero.contains(event.relatedTarget)) resumeHeroAutoplay();
  });
}

function pauseHeroAutoplay() {
  heroPaused = true;
  if (heroTimer) window.clearTimeout(heroTimer);
  heroTimer = 0;
}

function resumeHeroAutoplay() {
  heroPaused = false;
  scheduleHeroAutoplay();
}

function scheduleHeroAutoplay() {
  const hero = document.querySelector(".hero");
  if (!readWebsitePreferences().heroAutoplay || heroPaused || heroTimer || heroItems.length < 2 || !hero || document.hidden || hero.matches(":hover, :focus-within")) return;
  heroTimer = window.setTimeout(() => {
    heroTimer = 0;
    showHeroSlide((heroIndex + 1) % heroItems.length);
  }, 6000);
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseHeroAutoplay();
  else resumeHeroAutoplay();
});

function showHeroSlide(index) {
  const hero = document.querySelector(".hero");
  if (!hero || !heroItems.length) return;
  const nextIndex = (index + heroItems.length) % heroItems.length;
  if (nextIndex === heroIndex) {
    scheduleHeroAutoplay();
    return;
  }

  const item = heroItems[nextIndex];
  const inactiveImage = [...hero.querySelectorAll(".hero-backdrop")].find((image) => !image.classList.contains("is-active"));
  if (!inactiveImage) return;
  const token = ++heroTransitionToken;
  const nextImageUrl = imageUrl(item.backdrop_path, "w1280");
  const nextImage = new Image();
  nextImage.srcset = item.backdrop_path ? `${imageUrl(item.backdrop_path, "w780")} 780w, ${nextImageUrl} 1280w` : "";
  nextImage.sizes = "100vw";
  nextImage.decoding = "async";
  nextImage.onload = () => {
    if (token !== heroTransitionToken || !hero.isConnected) return;
    inactiveImage.srcset = nextImage.srcset;
    inactiveImage.sizes = nextImage.sizes;
    inactiveImage.src = nextImageUrl;
    inactiveImage.classList.add("is-active");
    hero.querySelectorAll(".hero-backdrop.is-active").forEach((image) => {
      if (image !== inactiveImage) image.classList.remove("is-active");
    });
    heroIndex = nextIndex;
    const content = hero.querySelector(".hero-content");
    content.outerHTML = heroContentMarkup(item);
    const updatedContent = hero.querySelector(".hero-content");
    updatedContent.classList.add("hero-content-enter");
    hero.querySelector(".hero-pagination")?.remove();
    hero.querySelector(".hero-arrow-prev")?.remove();
    hero.querySelector(".hero-arrow-next")?.remove();
    hero.insertAdjacentHTML("beforeend", heroControlsMarkup());
    scheduleHeroAutoplay();
  };
  nextImage.onerror = () => {
    if (token === heroTransitionToken) scheduleHeroAutoplay();
  };
  nextImage.src = nextImageUrl;
}

function navigateHero(direction) {
  if (heroItems.length < 2) return;
  if (heroTimer) window.clearTimeout(heroTimer);
  heroTimer = 0;
  showHeroSlide(heroIndex + direction);
}

async function renderCollection(type, pageNumber = 1) {
  setActiveNav(type === "tv" ? "tv" : "movies");
  if (!apiKey) { page.innerHTML = configPanel(); return; }
  if (pageNumber === 1) setLoading(type === "tv" ? "Loading popular series..." : "Loading popular movies...");
  else {
    const button = document.querySelector(".load-more");
    if (button) { button.disabled = true; button.textContent = "Loading..."; }
  }

  function renderLocalLibrary(view) {
    setActiveNav("");
    const isWatchlist = view === "watchlist";
    const entries = isWatchlist ? readWatchlist() : readPlaybackHistory();
    const title = isWatchlist ? "My Watchlist" : view === "continue-watching" ? "Continue Watching" : "Watch History";
    const eyebrow = isWatchlist ? "SAVED FOR LATER" : view === "continue-watching" ? "PICK UP WHERE YOU LEFT OFF" : "RECENTLY STARTED";
    if (!entries.length) {
      const message = isWatchlist
        ? "Save movies and shows from their detail pages and they will appear here."
        : "Titles you start watching will be saved here on this device.";
      page.innerHTML = `<section class="listing-page local-library-page"><div class="listing-heading"><span class="eyebrow">${eyebrow}</span><h1>${title}<span class="heading-period">.</span></h1><p>${isWatchlist ? "Your personal collection, saved locally." : "Your viewing activity is stored locally on this device."}</p></div><div class="empty-state"><span>✦</span><h2>${isWatchlist ? "Your watchlist is waiting" : "Nothing here just yet"}</h2><p>${message}</p><a class="button button-outline" href="#/">Explore PRYPLAY</a></div></section>`;
      return;
    }
    const cards = entries.map((entry) => {
      const item = {
        id: entry.id,
        media_type: entry.type,
        title: entry.title,
        poster_path: entry.poster_path,
        release_date: entry.release_date || "",
        vote_average: entry.vote_average || 0
      };
      return `<div class="library-card">${cardMarkup(item, entry.type, isWatchlist ? null : entry)}${isWatchlist
        ? `<button class="library-remove" data-action="remove-watchlist" data-type="${entry.type}" data-id="${escapeHtml(entry.id)}">Remove from Watchlist</button>`
        : `<p class="library-watched-date">Last started ${entry.lastWatched ? new Date(entry.lastWatched).toLocaleDateString() : "Recently"}</p>`}</div>`;
    }).join("");
    page.innerHTML = `<section class="listing-page local-library-page"><div class="listing-heading"><span class="eyebrow">${eyebrow}</span><h1>${title}<span class="heading-period">.</span></h1><p>${isWatchlist ? "Your personal collection, saved locally." : "Your viewing activity is stored locally on this device."}</p></div><div class="listing-grid">${cards}</div></section>`;
  }
  try {
    const isTv = type === "tv";
    const data = await api(isTv ? "/tv/popular" : "/movie/popular", { page: pageNumber });
    if (pageNumber > 1 && document.querySelector(".listing-grid")) {
      document.querySelector(".listing-grid").insertAdjacentHTML("beforeend", data.results.map((item) => cardMarkup(item, type)).join(""));
      updateLoadMore(data, pageNumber, { action: "load-more", type });
    } else {
      page.innerHTML = `<section class="listing-page"><div class="listing-heading"><span class="eyebrow">${isTv ? "BINGE-WORTHY STORIES" : "THE BIG SCREEN, AT HOME"}</span><h1>${isTv ? "TV Shows" : "Movies"}<span class="heading-period">.</span></h1><p>${isTv ? "Your next favorite series starts here." : "Big stories. Brilliant performances. All in one place."}</p></div><div class="listing-grid">${data.results.map((item) => cardMarkup(item, type)).join("")}</div>${data.total_pages > pageNumber ? `<button class="button button-outline load-more" data-action="load-more" data-type="${type}" data-page="${pageNumber + 1}">Load more titles <span>↓</span></button>` : ""}</section>`;
    }
  } catch (error) { setError(error); }
}

async function renderSearch(query, pageNumber = 1) {
  setActiveNav("");
  if (!apiKey) { page.innerHTML = configPanel(); return; }
  if (pageNumber === 1) setLoading(`Searching for "${query}"...`);
  else {
    const button = document.querySelector(".load-more");
    if (button) { button.disabled = true; button.textContent = "Loading..."; }
  }
  try {
    const data = await api("/search/multi", { query, page: pageNumber, include_adult: false });
    const results = (data.results || []).filter((item) => item.media_type === "movie" || item.media_type === "tv");
    if (pageNumber > 1 && document.querySelector(".listing-grid")) {
      document.querySelector(".listing-grid").insertAdjacentHTML("beforeend", results.map((item) => cardMarkup(item, item.media_type)).join(""));
      updateLoadMore(data, pageNumber, { action: "search-more", query });
    } else {
      page.innerHTML = `<section class="listing-page"><div class="listing-heading search-heading"><span class="eyebrow">YOUR SEARCH</span><h1>Results<span class="heading-period">.</span></h1><p>${data.total_results ? `Found ${data.total_results.toLocaleString()} results for “${escapeHtml(query)}”` : `No results found for “${escapeHtml(query)}”`}</p></div>${results.length ? `<div class="listing-grid">${results.map((item) => cardMarkup(item, item.media_type)).join("")}</div>${data.total_pages > pageNumber ? `<button class="button button-outline load-more" data-action="search-more" data-page="${pageNumber + 1}" data-query="${escapeHtml(query)}">Load more results <span>↓</span></button>` : ""}` : `<div class="empty-state"><span>⌕</span><h2>Nothing came up</h2><p>Try a different title or check the spelling.</p></div>`}</section>`;
    }
  } catch (error) { setError(error); }
}

async function renderGenres() {
  setActiveNav("genres");
  if (!apiKey) { page.innerHTML = configPanel(); return; }
  setLoading("Curating genres for you...");
  try {
    const [movieGenres, tvGenres, trending, popularMovies, popularTv] = await Promise.all([
      api("/genre/movie/list"),
      api("/genre/tv/list"),
      api("/trending/all/week"),
      api("/movie/popular"),
      api("/tv/popular")
    ]);
    const samples = [
      ...(trending.results || []),
      ...(popularMovies.results || []).map((item) => ({ ...item, media_type: "movie" })),
      ...(popularTv.results || []).map((item) => ({ ...item, media_type: "tv" }))
    ];
    const genreCards = await categoryMarkup(movieGenres.genres || [], tvGenres.genres || [], samples);
    page.innerHTML = `<section class="listing-page genres-page"><div class="genres-intro"><span class="eyebrow">FIND YOUR NEXT FAVORITE</span><h1>Stories by genre<span class="heading-period">.</span></h1><p>Explore movies and shows shaped around the moods, worlds, and stories you love.</p></div>${genreCards}</section>`;
  } catch (error) { setError(error); }
}

async function renderGenre(genreId, name, pageNumber = 1, tvGenreId = "", mediaFilter = "all", sortFilter = "popularity.desc") {
  setActiveNav("genres");
  if (!apiKey) { page.innerHTML = configPanel(); return; }
  if (pageNumber === 1) setLoading(`Finding ${name} titles...`);
  else {
    const button = document.querySelector(".load-more");
    if (button) { button.disabled = true; button.textContent = "Loading..."; }
  }
  try {
    const requests = [];
    const hasMovieGenre = genreId && genreId !== "0" && mediaFilter !== "tv";
    const hasTvGenre = Boolean(tvGenreId) && mediaFilter !== "movie";
    const movieSort = sortFilter === "newest" ? "primary_release_date.desc" : sortFilter;
    const tvSort = sortFilter === "newest" ? "first_air_date.desc" : sortFilter;
    if (hasMovieGenre) requests.push(api("/discover/movie", {
      with_genres: genreId,
      sort_by: movieSort,
      ...(sortFilter === "vote_average.desc" ? { "vote_count.gte": 100 } : {}),
      page: pageNumber
    }));
    if (hasTvGenre) requests.push(api("/discover/tv", {
      with_genres: tvGenreId,
      sort_by: tvSort,
      ...(sortFilter === "vote_average.desc" ? { "vote_count.gte": 100 } : {}),
      page: pageNumber
    }));
    const data = await Promise.all(requests);
    let dataIndex = 0;
    const movieData = hasMovieGenre ? data[dataIndex++] : { results: [], total_pages: 0 };
    const tvData = hasTvGenre ? data[dataIndex] : null;
    const results = [
      ...(movieData.results || []).map((item) => ({ ...item, media_type: "movie" })),
      ...(tvData?.results || []).map((item) => ({ ...item, media_type: "tv" }))
    ].sort((a, b) => {
      if (sortFilter === "vote_average.desc") return (b.vote_average || 0) - (a.vote_average || 0);
      if (sortFilter === "newest") return (b.release_date || b.first_air_date || "").localeCompare(a.release_date || a.first_air_date || "");
      return (b.popularity || 0) - (a.popularity || 0);
    });
    const totalPages = Math.max(movieData.total_pages || 0, tvData?.total_pages || 0);
    if (pageNumber > 1 && document.querySelector(".listing-grid")) {
      document.querySelector(".listing-grid").insertAdjacentHTML("beforeend", results.map((item) => cardMarkup(item, item.media_type)).join(""));
      updateLoadMore({ total_pages: totalPages }, pageNumber, { action: "genre-more", id: genreId, name, tvid: tvGenreId, media: mediaFilter, sort: sortFilter });
    } else {
      const mediaLabel = mediaFilter === "movie" ? "movies" : mediaFilter === "tv" ? "TV shows" : "movies and TV shows";
      const params = new URLSearchParams({ name, media: mediaFilter, sort: sortFilter });
      if (tvGenreId) params.set("tv", tvGenreId);
      const filters = `<div class="genre-results-toolbar" aria-label="Filter genre results">
        <label class="genre-filter"><span>SHOW</span><select data-genre-filter="media" aria-label="Filter by content type">
          <option value="all" ${mediaFilter === "all" ? "selected" : ""}>Movies &amp; TV Shows</option>
          <option value="movie" ${mediaFilter === "movie" ? "selected" : ""}>Movies</option>
          <option value="tv" ${mediaFilter === "tv" ? "selected" : ""}>TV Shows</option>
        </select></label>
        <label class="genre-filter"><span>SORT BY</span><select data-genre-filter="sort" aria-label="Sort genre results">
          <option value="popularity.desc" ${sortFilter === "popularity.desc" ? "selected" : ""}>Most Popular</option>
          <option value="vote_average.desc" ${sortFilter === "vote_average.desc" ? "selected" : ""}>Top Rated</option>
          <option value="newest" ${sortFilter === "newest" ? "selected" : ""}>Newest</option>
        </select></label>
      </div>`;
      const empty = `<div class="empty-state"><span>⌕</span><h2>No titles in this collection yet</h2><p>Try a different content filter or genre.</p></div>`;
      page.innerHTML = `<section class="listing-page genre-results-page"><div class="listing-heading"><a class="genre-back-link" href="#/genres">${icon("back")} All genres</a><span class="eyebrow">EXPLORE BY MOOD</span><h1>${escapeHtml(name)}<span class="heading-period">.</span></h1><p>Popular ${mediaLabel} in the ${escapeHtml(name.toLowerCase())} collection.</p></div>${filters}${results.length ? `<div class="listing-grid">${results.map((item) => cardMarkup(item, item.media_type)).join("")}</div>` : empty}${totalPages > pageNumber && results.length ? `<button class="button button-outline load-more" data-action="genre-more" data-id="${escapeHtml(genreId)}" data-tvid="${escapeHtml(tvGenreId)}" data-name="${escapeHtml(name)}" data-media="${mediaFilter}" data-sort="${sortFilter}" data-page="${pageNumber + 1}">Load more titles <span>↓</span></button>` : ""}</section>`;
    }
  } catch (error) { setError(error); }
}

async function renderLanguage(languageCode, name, pageNumber = 1) {
  setActiveNav("language");
  if (!apiKey) { page.innerHTML = configPanel(); return; }
  if (pageNumber === 1) setLoading(`Finding ${name} movies...`);
  else {
    const button = document.querySelector(".load-more");
    if (button) { button.disabled = true; button.textContent = "Loading..."; }
  }
  try {
    const data = await api("/discover/movie", {
      with_original_language: languageCode,
      sort_by: "popularity.desc",
      page: pageNumber
    });
    if (pageNumber > 1 && document.querySelector(".listing-grid")) {
      document.querySelector(".listing-grid").insertAdjacentHTML("beforeend", data.results.map((item) => cardMarkup(item, "movie")).join(""));
      updateLoadMore(data, pageNumber, { action: "language-more", id: languageCode, name });
    } else {
      page.innerHTML = `<section class="listing-page"><div class="listing-heading"><span class="eyebrow">BROWSE BY LANGUAGE</span><h1>${escapeHtml(name)}<span class="heading-period">.</span></h1><p>Popular movies originally made in ${escapeHtml(name)}.</p></div><div class="listing-grid">${data.results.map((item) => cardMarkup(item, "movie")).join("")}</div>${data.total_pages > pageNumber ? `<button class="button button-outline load-more" data-action="language-more" data-id="${escapeHtml(languageCode)}" data-name="${escapeHtml(name)}" data-page="${pageNumber + 1}">Load more titles <span>↓</span></button>` : ""}</section>`;
    }
  } catch (error) { setError(error); }
}

function updateLoadMore(data, pageNumber, attributes) {
  const button = document.querySelector(".load-more");
  if (!button) return;
  if (data.total_pages <= pageNumber) { button.remove(); return; }
  button.disabled = false;
  button.textContent = attributes.action === "search-more" ? "Load more results ↓" : "Load more titles ↓";
  button.dataset.page = String(pageNumber + 1);
  for (const [key, value] of Object.entries(attributes)) {
    if (key !== "action") button.dataset[key] = value;
  }
}

function movieLanguageName(languageCode) {
  if (!languageCode) return "Not listed";
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(languageCode) || languageCode.toUpperCase();
  } catch {
    return languageCode.toUpperCase();
  }
}

function detailMetadataCard(label, value, note = "") {
  if (!value) return "";
  return `<article class="movie-metadata-card"><span class="movie-metadata-label">${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong>${note ? `<span class="movie-metadata-note">${escapeHtml(note)}</span>` : ""}</article>`;
}

function statusLabel(status) {
  const labels = {
    "Returning Series": "Ongoing",
    "In Production": "In production",
    Planned: "Upcoming",
    "Post Production": "Post-production"
  };
  return labels[status] || status || "";
}

function personLinkMarkup(person, label = person.name) {
  const name = escapeHtml(label);
  return person.id
    ? `<a class="detail-person-link" href="https://www.themoviedb.org/person/${encodeURIComponent(person.id)}" target="_blank" rel="noopener noreferrer">${name}</a>`
    : name;
}

function crewGroupMarkup(label, people) {
  const uniquePeople = [...new Map(people.filter((person) => person?.name).map((person) => [person.id || person.name, person])).values()];
  if (!uniquePeople.length) return "";
  return `<div class="detail-crew-group"><h3>${escapeHtml(label)}</h3><p>${uniquePeople.map((person) => personLinkMarkup(person)).join(", ")}</p></div>`;
}

function certificationFor(item, type) {
  const entries = type === "movie"
    ? (item.release_dates?.results || []).flatMap((country) =>
      (country.release_dates || []).filter((release) => release.certification)
        .map((release) => ({ rating: release.certification, country: country.iso_3166_1 }))
    )
    : (item.content_ratings?.results || []).filter((entry) => entry.rating)
      .map((entry) => ({ rating: entry.rating, country: entry.iso_3166_1 }));
  return entries.find((entry) => entry.country === "US") || entries[0] || null;
}

function detailImages(item) {
  const images = [];
  const add = (path, label) => {
    if (path && !images.some((image) => image.path === path)) images.push({ path, label });
  };
  add(item.poster_path, "Poster");
  add(item.backdrop_path, "Backdrop");
  for (const image of (item.images?.posters || []).slice(0, 4)) add(image.file_path, "Poster");
  for (const image of (item.images?.backdrops || []).slice(0, 8)) add(image.file_path, "Still");
  for (const image of (item.images?.logos || []).slice(0, 2)) add(image.file_path, "Artwork");
  return images.slice(0, 12);
}

function detailGalleryMarkup(item, title) {
  const images = detailImages(item);
  if (!images.length) return "";
  return `<section class="movie-extra-section" aria-labelledby="detail-gallery-heading">
    <div class="movie-extra-heading"><span class="eyebrow">VISUAL ARCHIVE</span><h2 id="detail-gallery-heading">Images &amp; media</h2></div>
    <div class="detail-gallery">${images.map((image, index) => `<button class="detail-gallery-item" type="button" data-action="image-preview" data-image-path="${escapeHtml(image.path)}" data-image-kind="${escapeHtml(image.label)}" data-caption="${escapeHtml(`${title} ${image.label.toLowerCase()} ${index + 1}`)}" aria-label="Preview ${escapeHtml(image.label.toLowerCase())} ${index + 1} for ${escapeHtml(title)}">
      <img src="${escapeHtml(imageUrl(image.path, "w500"))}" alt="${escapeHtml(`${title} ${image.label.toLowerCase()} ${index + 1}`)}" loading="lazy" decoding="async">
      <span>${escapeHtml(image.label)}</span>
    </button>`).join("")}</div>
  </section>`;
}

function richDetailsMarkup(item, type) {
  const credits = item.credits || {};
  const cast = (credits.cast || []).slice(0, 10);
  const crew = credits.crew || [];
  const certification = certificationFor(item, type);
  const title = titleOf(item);
  const rating = Number(item.vote_average);
  const votes = Number(item.vote_count);
  const languages = [...new Set((item.spoken_languages || []).map((language) => language.english_name || language.name).filter(Boolean))];
  const castHeading = item.genres?.some((genre) => genre.name?.toLowerCase() === "animation")
    ? "Voice cast & characters"
    : "Top-billed cast";
  const metadata = [
    Number.isFinite(rating) && rating > 0 ? detailMetadataCard("Overall score", `${rating.toFixed(1)} / 10`, Number.isFinite(votes) && votes > 0 ? `${votes.toLocaleString()} votes` : "") : "",
    certification ? detailMetadataCard(type === "movie" ? "Age certification" : "Content rating", certification.rating, `${certification.country} classification`) : "",
    item.original_language ? detailMetadataCard("Original language", movieLanguageName(item.original_language)) : "",
    languages.length ? detailMetadataCard("Available languages", languages.join(", ")) : "",
    type === "movie"
      ? detailMetadataCard("Release date", item.release_date ? new Date(`${item.release_date}T00:00:00`).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : "")
      : detailMetadataCard("First air date", item.first_air_date ? new Date(`${item.first_air_date}T00:00:00`).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : ""),
    type === "movie"
      ? (Number(item.runtime) > 0 ? detailMetadataCard("Runtime", `${item.runtime} min`) : "")
      : (item.episode_run_time?.length ? detailMetadataCard("Episode duration", `${item.episode_run_time.join("–")} min`) : ""),
    type === "tv" && item.last_air_date ? detailMetadataCard("Last air date", new Date(`${item.last_air_date}T00:00:00`).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })) : "",
    type === "tv" && Number(item.number_of_seasons) > 0 ? detailMetadataCard("Seasons", String(item.number_of_seasons)) : "",
    type === "tv" && Number(item.number_of_episodes) > 0 ? detailMetadataCard("Episodes", item.number_of_episodes.toLocaleString()) : "",
    detailMetadataCard("Status", statusLabel(item.status)),
    item.production_companies?.length ? detailMetadataCard("Production companies", item.production_companies.map((company) => company.name).filter(Boolean).join(", ")) : "",
    type === "tv" && item.networks?.length ? detailMetadataCard("Networks", item.networks.map((network) => network.name).filter(Boolean).join(", ")) : ""
  ].filter(Boolean).join("");
  const crewMarkup = type === "movie"
    ? [
      crewGroupMarkup("Director", crew.filter((person) => person.job === "Director")),
      crewGroupMarkup("Writers & screenplay", crew.filter((person) => ["Writer", "Screenplay", "Story"].includes(person.job))),
      crewGroupMarkup("Producers", crew.filter((person) => ["Producer", "Executive Producer"].includes(person.job))),
      crewGroupMarkup("Other crew", crew.filter((person) => ["Director of Photography", "Editor", "Original Music Composer"].includes(person.job)))
    ].join("")
    : [
      crewGroupMarkup("Creators", item.created_by || []),
      crewGroupMarkup("Directors", crew.filter((person) => person.job === "Director")),
      crewGroupMarkup("Writers", crew.filter((person) => ["Writer", "Screenplay", "Story"].includes(person.job))),
      crewGroupMarkup("Producers", crew.filter((person) => ["Producer", "Executive Producer"].includes(person.job))),
      crewGroupMarkup("Other crew", crew.filter((person) => ["Director of Photography", "Editor", "Original Music Composer"].includes(person.job)))
    ].join("");
  const reviews = item.reviews?.results || [];

  return `<section class="movie-extras rich-detail-content" aria-label="${escapeHtml(title)} details">
    ${metadata ? `<div class="movie-metadata-grid">${metadata}</div>` : ""}
    ${cast.length ? `<section class="movie-extra-section" aria-labelledby="detail-cast-heading">
      <div class="movie-extra-heading"><span class="eyebrow">THE PEOPLE</span><h2 id="detail-cast-heading">${castHeading}</h2></div>
      <div class="movie-cast-grid">${cast.map((person) => `<article class="movie-cast-card">
        ${person.profile_path ? `<img src="${escapeHtml(imageUrl(person.profile_path, "w185"))}" alt="${escapeHtml(`${person.name} profile`)}" loading="lazy" decoding="async">` : ""}
        <div><strong>${personLinkMarkup(person)}</strong>${person.character ? `<span>${escapeHtml(person.character)}</span>` : ""}</div>
      </article>`).join("")}</div>
    </section>` : ""}
    ${crewMarkup ? `<section class="movie-extra-section" aria-labelledby="detail-crew-heading">
      <div class="movie-extra-heading"><span class="eyebrow">BEHIND THE SCENES</span><h2 id="detail-crew-heading">Cast &amp; crew</h2></div><div class="detail-crew-grid">${crewMarkup}</div>
    </section>` : ""}
    ${detailGalleryMarkup(item, title)}
    ${item.reviews ? `<section class="movie-extra-section" aria-labelledby="detail-reviews-heading">
      <div class="movie-extra-heading"><span class="eyebrow">AUDIENCE NOTES</span><h2 id="detail-reviews-heading">Reviews</h2></div>
      ${reviews.length ? `<div class="movie-reviews-grid">${reviews.slice(0, 3).map((review) => {
        const content = review.content || "";
        const excerpt = content.length > 700 ? `${content.slice(0, 700).trimEnd()}…` : content;
        const reviewRating = review.author_details?.rating;
        const date = review.created_at ? new Date(review.created_at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "";
        return `<article class="movie-review-card">
          <div class="movie-review-byline"><strong>${escapeHtml(review.author || "TMDB member")}</strong>${reviewRating != null ? `<span>${Number(reviewRating).toFixed(1)} / 10</span>` : ""}</div>
          ${date ? `<time datetime="${escapeHtml(review.created_at)}">${escapeHtml(date)}</time>` : ""}
          ${excerpt ? `<p>${escapeHtml(excerpt)}</p>` : ""}
        </article>`;
      }).join("")}</div>` : '<p class="movie-extra-message">No reviews are available yet.</p>'}
    </section>` : ""}
  </section>`;
}

async function renderDetails(type, id) {
  setActiveNav("");
  setLoading("Gathering the details...");
  try {
    const item = await fetchTitleDetails(type, id);
    const videos = item.videos || {};
    const credits = item.credits || {};
    const trailer = (videos.results || []).find((video) => video.site === "YouTube" && (video.type === "Trailer" || video.type === "Teaser"));
    const backdrop = imageUrl(item.backdrop_path, "w1280");
    const genres = (item.genres || []).map((genre) => `<span class="genre-chip">${escapeHtml(genre.name)}</span>`).join("");
    const cast = (credits.cast || []).slice(0, 5).map((person) => person.name).join(" · ");
    let seasons = "";
    if (type === "tv") {
      const availableSeasons = (item.seasons || []).filter((season) => season.season_number > 0);
      const initialSeason = availableSeasons[0]?.season_number || 1;
      seasons = `<div class="episode-browser"><div class="season-picker"><label for="season-select">Season</label><select id="season-select">${availableSeasons.map((season) => `<option value="${season.season_number}">${escapeHtml(season.name)}</option>`).join("")}</select><a class="button button-outline season-detail-link" id="season-details-link" href="#/tv/${item.id}/season/${initialSeason}">Season details</a><label for="episode-select">Episode</label><select id="episode-select" data-show-id="${item.id}"><option>Loading episodes...</option></select><button class="button button-primary episode-play" data-action="watch-episode" data-type="tv" data-id="${item.id}" data-title="${escapeHtml(titleOf(item))}" data-poster="${escapeHtml(item.poster_path || "")}" data-year="${escapeHtml(yearOf(item))}" data-rating="${Number(item.vote_average || 0)}">${icon("play")} Play episode</button></div><div class="season-detail-summary" id="season-detail-summary"></div><div class="episode-list-heading"><div><span class="eyebrow">SEASON EPISODES</span><h2>Episodes</h2></div><span class="episode-count" id="episode-count"></span></div><div class="episode-list" id="episode-list" aria-live="polite"><div class="episode-list-loading"><span class="loader"></span><span>Loading episodes...</span></div></div></div>`;
    }
    page.innerHTML = `<section class="detail-page"><div class="detail-backdrop" style="--detail-image:url('${backdrop}')">${comingSoonMarkup(item, type)}</div><div class="detail-content"><button class="back-link" data-action="back">${icon("back")} Back to browsing</button><div class="detail-layout"><div class="detail-poster">${item.poster_path ? `<img ${responsiveImageAttrs(item.poster_path, "(max-width: 760px) 25vw, 280px")} alt="${escapeHtml(titleOf(item))} poster" loading="eager" decoding="async">${comingSoonMarkup(item, type)}` : '<div class="poster-placeholder">PRY<span>PLAY</span></div>'}</div><div class="detail-copy"><span class="eyebrow">${type === "tv" ? "SERIES" : "FEATURED FILM"} <span class="kicker-divider">/</span> ${escapeHtml(yearOf(item))}</span><h1>${escapeHtml(titleOf(item))}</h1><div class="detail-facts"><span class="rating">${icon("star")} ${Number(item.vote_average || 0).toFixed(1)}</span><span>${type === "tv" ? `${item.number_of_seasons || 0} Seasons` : item.runtime ? `${item.runtime} min` : "Feature film"}</span><span>${escapeHtml(item.original_language?.toUpperCase() || "")}</span></div><div class="genre-list">${genres}</div><h2>Overview</h2><p class="overview">${escapeHtml(item.overview || "No description is available for this title yet.")}</p>${cast ? `<p class="cast-line"><strong>Starring</strong> ${escapeHtml(cast)}</p>` : ""}<div class="detail-actions"><button class="button button-primary" data-action="${type === "tv" ? "watch-episode" : "play"}" data-type="${type}" data-id="${item.id}" data-title="${escapeHtml(titleOf(item))}" data-poster="${escapeHtml(item.poster_path || "")}" data-year="${escapeHtml(yearOf(item))}" data-rating="${Number(item.vote_average || 0)}">${icon("play")} ${type === "tv" ? "Play first episode" : "Watch now"}</button>${trailer ? `<button class="button button-glass" data-action="trailer" data-key="${escapeHtml(trailer.key)}">${icon("play")} Watch trailer</button>` : ""}<button class="button button-glass" data-action="toggle-favorite" data-type="${type}" data-id="${item.id}" data-title="${escapeHtml(titleOf(item))}" data-poster="${escapeHtml(item.poster_path || "")}" data-year="${escapeHtml(yearOf(item))}" data-rating="${Number(item.vote_average || 0)}">${isFavorited(type, item.id) ? "Remove Favorite" : "Add to Favorites"}</button><button class="button button-glass" data-action="toggle-watchlist" data-type="${type}" data-id="${item.id}" data-title="${escapeHtml(titleOf(item))}" data-poster="${escapeHtml(item.poster_path || "")}" data-year="${escapeHtml(yearOf(item))}" data-rating="${Number(item.vote_average || 0)}">${isWatchlisted(type, item.id) ? "Remove from Watch Later" : "Watch Later"}</button></div>${seasons}</div></div></div></section>${richDetailsMarkup(item, type)}<div id="detail-recommendations" class="detail-recommendations" aria-live="polite"></div>`;
    loadGenreRecommendations(type, id, item.genres || []);
    if (type === "tv") await loadEpisodes(id, Number(document.querySelector("#season-select")?.value || 1));
  } catch (error) { setError(error); }
}

function animeReviewsMarkup(reviews, sort = "rating-desc", minimum = 0) {
  const filtered = reviews.filter((review) => Number(review.rating || 0) >= minimum);
  filtered.sort((left, right) => {
    if (sort === "rating-asc") return Number(left.rating || 0) - Number(right.rating || 0);
    if (sort === "newest") return Number(right.createdAt || 0) - Number(left.createdAt || 0);
    return Number(right.rating || 0) - Number(left.rating || 0);
  });
  const cards = filtered.map((review) => {
    const body = review.summary || review.body || "";
    const excerpt = body.length > 700 ? `${body.slice(0, 700).trimEnd()}…` : body;
    const date = review.createdAt
      ? new Date(Number(review.createdAt) * 1000).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
      : "";
    return `<article class="movie-review-card"><div class="movie-review-byline"><strong>${escapeHtml(review.user?.name || "Community member")}</strong><span>${Number(review.rating || 0)} / 100</span></div>${date ? `<time>${escapeHtml(date)}</time>` : ""}<p>${escapeHtml(excerpt || "No review text provided.")}</p></article>`;
  }).join("");
  return `<div class="anime-review-controls"><label>Sort reviews<select id="anime-reviews-sort"><option value="rating-desc" ${sort === "rating-desc" ? "selected" : ""}>Highest rated</option><option value="rating-asc" ${sort === "rating-asc" ? "selected" : ""}>Lowest rated</option><option value="newest" ${sort === "newest" ? "selected" : ""}>Newest</option></select></label><label>Minimum score<select id="anime-reviews-min">${[0, 50, 70, 90].map((score) => `<option value="${score}" ${minimum === score ? "selected" : ""}>${score ? `${score}+` : "Any score"}</option>`).join("")}</select></label></div>${cards ? `<div class="movie-reviews-grid">${cards}</div>` : '<p class="movie-extra-message">No reviews match these filters.</p>'}`;
}

function updateMeta(selector, content) {
  const element = document.querySelector(selector);
  if (element) element.content = content;
}

function resetAnimeSeo() {
  document.title = "PRYPLAY — Stories worth staying in for";
  updateMeta('meta[name="description"]', "Discover movies, series, and anime on PRYPLAY.");
  updateMeta('meta[property="og:title"]', "PRYPLAY — Stories worth staying in for");
  updateMeta('meta[property="og:description"]', "Discover movies, series, and anime on PRYPLAY.");
  updateMeta('meta[property="og:url"]', "https://pryplay.vercel.app/");
  updateMeta('meta[property="og:image"]', PRYPLAY_LOGO_URL);
  updateMeta('meta[name="twitter:title"]', "PRYPLAY — Stories worth staying in for");
  updateMeta('meta[name="twitter:description"]', "Discover movies, series, and anime on PRYPLAY.");
  updateMeta('meta[name="twitter:image"]', PRYPLAY_LOGO_URL);
  document.querySelector("#anime-structured-data")?.remove();
}

function updateAnimeSeo(media, episode = null) {
  const activePath = window.location.hash.slice(1).split("?")[0];
  const expectedPath = episode ? `/anime/watch/${media.id}` : `/anime/${media.id}`;
  if (!animeMode || activePath !== expectedPath) return;
  const anime = normalizeAnime(media);
  const name = episode ? `${anime.title} · Episode ${episode}` : anime.title;
  const description = (anime.overview || `Explore ${anime.title} on PRYPLAY.`).slice(0, 280);
  const url = window.location.href;
  const image = anime.poster_path || PRYPLAY_LOGO_URL;
  document.title = `${name} — PRYPLAY Anime`;
  updateMeta('meta[name="description"]', description);
  updateMeta('meta[property="og:title"]', name);
  updateMeta('meta[property="og:description"]', description);
  updateMeta('meta[property="og:url"]', url);
  updateMeta('meta[property="og:image"]', image);
  updateMeta('meta[name="twitter:title"]', name);
  updateMeta('meta[name="twitter:description"]', description);
  updateMeta('meta[name="twitter:image"]', image);
  const structuredData = episode
    ? {
      "@context": "https://schema.org",
      "@type": "TVEpisode",
      name,
      episodeNumber: Number(episode),
      partOfSeries: {
        "@type": "TVSeries",
        name: anime.title,
        url: media.animeSource === "tmdb"
          ? `https://www.themoviedb.org/${media.tmdbType}/${media.tmdbId}`
          : `https://anilist.co/anime/${media.id}`
      },
      url,
      image
    }
    : {
      "@context": "https://schema.org",
      "@type": media.format === "MOVIE" ? "Movie" : "TVSeries",
      name: anime.title,
      description,
      url,
      image,
      sameAs: media.animeSource === "tmdb"
        ? `https://www.themoviedb.org/${media.tmdbType}/${media.tmdbId}`
        : `https://anilist.co/anime/${media.id}`,
      ...(media.genres?.length ? { genre: media.genres } : {}),
      ...(media.startDate?.year ? { datePublished: String(media.startDate.year) } : {}),
      ...(Number(media.episodes) > 0 ? { numberOfEpisodes: Number(media.episodes) } : {})
    };
  let script = document.querySelector("#anime-structured-data");
  if (!script) {
    script = document.createElement("script");
    script.id = "anime-structured-data";
    script.type = "application/ld+json";
    document.head.append(script);
  }
  script.textContent = JSON.stringify(structuredData);
}

async function shareAnimeUrl(path, title) {
  const url = `${window.location.origin}${window.location.pathname}${path}`;
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
      showToast(error.message || "The share sheet could not be opened.");
      return;
    }
  }
  try {
    if (!navigator.clipboard?.writeText) throw new Error("Clipboard access is unavailable in this browser.");
    await navigator.clipboard.writeText(url);
    showToast("Anime link copied.");
  } catch (error) {
    const copied = window.prompt("Copy this anime link:", url);
    if (copied === null) showToast(error.message || "Could not share this anime link.");
  }
}

async function renderAnimeDetails(id, routeOptions = {}) {
  setActiveNav("");
  setLoading("Gathering anime details...");
  let fallbackReason = "";
  try {
    let media;
    const tmdbRoute = String(id).match(/^tmdb-(movie|tv)-(\d+)$/);
    if (tmdbRoute) {
      const type = tmdbRoute[1];
      const details = await fetchTitleDetails(type, tmdbRoute[2]);
      verifyTmdbAnimeDetails(details, titleOf(details));
      media = tmdbAnimeMedia(details, type, id);
    } else if (routeOptions.source === "tmdb" && routeOptions.tmdbId) {
      const type = routeOptions.mediaType === "movie" ? "movie" : "tv";
      const details = await fetchTitleDetails(type, routeOptions.tmdbId);
      verifyTmdbAnimeDetails(details, routeOptions.title || titleOf(details));
      media = tmdbAnimeMedia(details, type, id);
    } else {
      try {
        media = await fetchAnimeDetails(id);
      } catch (error) {
        if (!isAniListUnavailable(error) || !routeOptions.title) throw error;
        const match = await findTmdbAnimeByTitle(routeOptions.title);
        media = tmdbAnimeMedia(match.details, match.type, id);
        fallbackReason = `AniList failed: ${error.message || "request unavailable"}.`;
      }
    }
    const item = normalizeAnime(media);
    const title = titleOf(item);
    const description = plainAnimeDescription(media.description || "");
    const animeMovie = media.format === "MOVIE";
    const metadataFallback = media.animeSource === "tmdb";
    const playbackMetadata = `data-source="${metadataFallback ? "tmdb" : ""}" data-tmdb-id="${escapeHtml(media.tmdbId || "")}" data-player-type="${escapeHtml(media.tmdbType || (animeMovie ? "movie" : "tv"))}"`;
    const listEntry = readAnimeWatchlist().find((entry) => String(entry.id) === String(media.id));
    const isFavorite = readAnimeFavorites().some((entry) => String(entry.id) === String(media.id));
    animeReviews = media.reviews?.nodes || [];
    const relationEdges = (media.relations?.edges || []).filter((edge) => edge.node?.type === "ANIME");
    const seasonOptions = [
      ...relationEdges.filter((edge) => edge.relationType === "PREQUEL").map((edge) => ({
        id: edge.node.id,
        label: `Previous · ${edge.node.title?.english || edge.node.title?.romaji || "Anime"}`
      })),
      { id: media.id, label: `Current · ${title}` },
      ...relationEdges.filter((edge) => edge.relationType === "SEQUEL").map((edge) => ({
        id: edge.node.id,
        label: `Next · ${edge.node.title?.english || edge.node.title?.romaji || "Anime"}`
      }))
    ];
    const tmdbSeasons = media.tmdbSeasons || [];
    const selectedTmdbSeason = tmdbSeasons[0]?.season_number || 1;
    const selectedTmdbEpisodeCount = tmdbSeasons.find((season) => Number(season.season_number) === Number(selectedTmdbSeason))?.episode_count || media.episodes || 1;
    const seasons = animeMovie ? "" : metadataFallback
      ? `<div class="episode-browser anime-episode-browser"><div class="season-picker">
        <label for="anime-tmdb-season">Season</label>
        <select id="anime-tmdb-season" data-tmdb-id="${escapeHtml(media.tmdbId)}">${tmdbSeasons.map((season) => `<option value="${season.season_number}" data-episode-count="${Number(season.episode_count || 1)}">${escapeHtml(season.name || `Season ${season.season_number}`)}</option>`).join("")}</select>
        <label for="anime-tmdb-episode">Episode</label>
        <select id="anime-tmdb-episode">${Array.from({ length: Math.max(1, Number(selectedTmdbEpisodeCount)) }, (_, index) => `<option value="${index + 1}">Episode ${index + 1}</option>`).join("")}</select>
        <button class="button button-primary episode-play" data-action="watch-anime" data-id="${escapeHtml(media.id)}" ${playbackMetadata} data-format="${escapeHtml(media.format || "TV")}" data-title="${escapeHtml(title)}" data-poster="${escapeHtml(item.poster_path)}" data-year="${escapeHtml(yearOf(item))}" data-rating="${Number(item.vote_average || 0)}" data-duration="${Number(media.duration || 0)}">${icon("play")} Play episode</button>
      </div></div>`
      : `<div class="episode-browser anime-episode-browser"><div class="season-picker">
        <label for="anime-season-select">Season / part</label>
        <select id="anime-season-select">${seasonOptions.map((season) => `<option value="${season.id}" ${String(season.id) === String(media.id) ? "selected" : ""}>${escapeHtml(season.label)}</option>`).join("")}</select>
        <label for="anime-episode-select">Episode</label>
        <select id="anime-episode-select">${Array.from({ length: Math.max(1, Number(media.episodes) || 1) }, (_, index) => `<option value="${index + 1}">Episode ${index + 1}</option>`).join("")}</select>
        <button class="button button-primary episode-play" data-action="watch-anime" data-id="${escapeHtml(media.id)}" ${playbackMetadata} data-format="${escapeHtml(media.format || "TV")}" data-title="${escapeHtml(title)}" data-poster="${escapeHtml(item.poster_path)}" data-year="${escapeHtml(yearOf(item))}" data-rating="${Number(item.vote_average || 0)}" data-duration="${Number(media.duration || 0)}">${icon("play")} Play episode</button>
      </div></div>`;
    const characters = (media.characters?.edges || []).map((edge) => `<article class="movie-cast-card"><div><strong>${escapeHtml(edge.node.name.full)}</strong><span>${escapeHtml(edge.role || "Character")}${edge.voiceActors?.[0] ? ` · Japanese voice: ${escapeHtml(edge.voiceActors[0].name.full)}` : ""}</span></div></article>`).join("");
    const staff = (media.staff?.edges || []).map((edge) => `<article class="detail-crew-group"><h3>${escapeHtml(edge.role)}</h3><p>${escapeHtml(edge.node.name.full)}</p></article>`).join("");
    const status = String(media.status || "UNKNOWN").replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
    const studios = (media.studios?.nodes || []).filter((studio) => metadataFallback || studio.isAnimationStudio).map((studio) => studio.name).join(", ");
    const genres = (media.genres || []).map((genre) => `<span class="genre-chip">${escapeHtml(genre)}</span>`).join("");
    const related = !metadataFallback && seasonOptions.length > 1 ? `<p class="anime-related-note">Season / part choices follow AniList sequel links.</p>` : "";
    const statusOptions = [
      ["PLANNING", "Plan to Watch"],
      ["CURRENT", "Watching"],
      ["COMPLETED", "Completed"],
      ["DROPPED", "Dropped"],
      ["PAUSED", "On Hold"]
    ];
    const personalControls = `<div class="anime-personal-controls">
      <label>My status<select id="anime-list-status" data-id="${media.id}" data-title="${escapeHtml(title)}" data-poster="${escapeHtml(item.poster_path)}" data-year="${escapeHtml(yearOf(item))}" data-format="${escapeHtml(media.format || "TV")}" data-duration="${Number(media.duration || 0)}" data-rating="${Number(item.vote_average || 0)}"><option value="">Choose status</option>${statusOptions.map(([value, label]) => `<option value="${value}" ${listEntry?.status === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>
      <label>My score<select id="anime-list-score" data-id="${media.id}" data-title="${escapeHtml(title)}" data-poster="${escapeHtml(item.poster_path)}" data-year="${escapeHtml(yearOf(item))}" data-format="${escapeHtml(media.format || "TV")}" data-duration="${Number(media.duration || 0)}" data-rating="${Number(item.vote_average || 0)}"><option value="">Not rated</option>${Array.from({ length: 10 }, (_, index) => (index + 1) * 10).map((score) => `<option value="${score}" ${Number(listEntry?.score || 0) === score ? "selected" : ""}>${score} / 100</option>`).join("")}</select></label>
      <button class="button button-outline" data-action="toggle-anime-favorite" data-id="${media.id}" data-title="${escapeHtml(title)}" data-poster="${escapeHtml(item.poster_path)}" data-year="${escapeHtml(yearOf(item))}" data-format="${escapeHtml(media.format || "TV")}" data-rating="${Number(item.vote_average || 0)}">${isFavorite ? "Remove favorite" : "Add favorite"}</button>
      <button class="button button-outline" data-action="share-anime" data-id="${escapeHtml(media.id)}" ${playbackMetadata} data-title="${escapeHtml(title)}">Share title</button>
      ${listEntry ? `<button class="button button-outline" data-action="remove-anime-watchlist" data-id="${media.id}">Remove from list</button>` : ""}
    </div>`;
    const nextAiring = media.nextAiringEpisode?.airingAt
      ? new Date(Number(media.nextAiringEpisode.airingAt) * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
      : "";
    const recommendations = (media.recommendations?.nodes || []).map((node) => node.mediaRecommendation).filter(Boolean).map(normalizeAnime);
    page.innerHTML = `${metadataFallback ? animeFallbackNotice(fallbackReason || "This title is using TMDB metadata; AniList-specific details are unavailable.") : ""}<section class="detail-page anime-detail-page"><div class="detail-backdrop" style="--detail-image:url('${escapeHtml(item.backdrop_path)}')"></div><div class="detail-content">
      <button class="back-link" data-action="back">${icon("back")} Back to anime</button>
      <div class="detail-layout"><div class="detail-poster">${item.poster_path ? `<img src="${escapeHtml(item.poster_path)}" alt="${escapeHtml(title)} poster" loading="eager" decoding="async">` : '<div class="poster-placeholder">PRY<span>PLAY</span></div>'}</div>
      <div class="detail-copy"><span class="eyebrow">ANIME <span class="kicker-divider">/</span> ${escapeHtml(yearOf(item))}</span><h1>${escapeHtml(title)}</h1>
      <div class="detail-facts"><span class="rating">${icon("star")} ${Number(item.vote_average || 0).toFixed(1)} community score</span><span>${escapeHtml(media.format || "Anime")}</span><span>${animeMovie ? "Feature film" : `${Number(media.episodes || 0) || "?"} Episodes`}</span><span>${escapeHtml(status)}</span>${nextAiring ? `<span>Next episode ${Number(media.nextAiringEpisode.episode)} · ${escapeHtml(nextAiring)}</span>` : ""}</div>
      <div class="genre-list">${genres}</div><h2>Overview</h2><p class="overview">${escapeHtml(description || "No description is available for this anime yet.")}</p>
      <div class="detail-actions"><button class="button button-primary" data-action="watch-anime" data-id="${escapeHtml(media.id)}" ${playbackMetadata} data-season="${selectedTmdbSeason}" data-format="${escapeHtml(media.format || "TV")}" data-title="${escapeHtml(title)}" data-poster="${escapeHtml(item.poster_path)}" data-year="${escapeHtml(yearOf(item))}" data-rating="${Number(item.vote_average || 0)}" data-duration="${Number(media.duration || 0)}">${icon("play")} ${animeMovie ? "Watch movie" : "Watch now"}</button>${!animeMovie && Number(media.episodes) > 0 ? `<button class="button button-glass" data-action="watch-anime-random" data-id="${escapeHtml(media.id)}" ${playbackMetadata} data-season="${selectedTmdbSeason}" data-format="${escapeHtml(media.format || "TV")}" data-title="${escapeHtml(title)}" data-poster="${escapeHtml(item.poster_path)}" data-year="${escapeHtml(yearOf(item))}" data-rating="${Number(item.vote_average || 0)}" data-duration="${Number(media.duration || 0)}" data-episode-count="${metadataFallback ? Number(selectedTmdbEpisodeCount) : Number(media.episodes)}">${icon("shuffle")} Random episode</button>` : ""}</div>
      ${personalControls}${seasons}${related}</div></div></div></section>
      <section class="movie-extras rich-detail-content anime-rich-details">
        <div class="movie-metadata-grid">${detailMetadataCard("Status", status)}${detailMetadataCard("Source", String(media.source || "Unknown").replaceAll("_", " "))}${media.seasonYear ? detailMetadataCard("Season year", String(media.seasonYear)) : ""}${studios ? detailMetadataCard(metadataFallback ? "Production companies" : "Animation studios", studios) : ""}${Number(media.averageScore) ? detailMetadataCard("Community score", `${Number(media.averageScore) / 10} / 10`, `${Number(media.popularity || 0).toLocaleString()} ${metadataFallback ? "TMDB votes" : "AniList popularity"}`) : ""}</div>
        ${characters ? `<section class="movie-extra-section"><div class="movie-extra-heading"><span class="eyebrow">THE PEOPLE</span><h2>${metadataFallback ? "Cast" : "Characters &amp; voice cast"}</h2></div><div class="movie-cast-grid">${characters}</div></section>` : ""}
        ${staff ? `<section class="movie-extra-section"><div class="movie-extra-heading"><span class="eyebrow">BEHIND THE SCENES</span><h2>Staff</h2></div><div class="detail-crew-grid">${staff}</div></section>` : ""}
        <section class="movie-extra-section"><div class="movie-extra-heading"><span class="eyebrow">AUDIENCE NOTES</span><h2>Reviews</h2></div>${animeReviewsMarkup(animeReviews)}</section>
      </section>${recommendations.length ? animeRowMarkup("Similar anime", recommendations, { eyebrow: "ANILIST RECOMMENDATIONS" }) : ""}`;
    updateAnimeSeo(media);
  } catch (error) {
    setError(error);
  }
}

function normalizedTitle(title) {
  return String(title || "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .replace(/([aeiou])\1+/g, "$1");
}

function animeFuzzyScore(media, query) {
  const search = normalizedTitle(query);
  const candidates = [
    media.title?.english,
    media.title?.romaji,
    media.title?.native,
    ...(media.synonyms || [])
  ].filter(Boolean).map(normalizedTitle);
  if (!search || !candidates.length) return 10;

  return Math.min(...candidates.map((candidate) => {
    if (candidate === search) return 0;
    if (candidate.startsWith(search)) return 0.5;
    if (candidate.includes(search)) return 1;
    let previous = Array.from({ length: candidate.length + 1 }, (_, index) => index);
    for (let row = 1; row <= search.length; row += 1) {
      const current = [row];
      for (let column = 1; column <= candidate.length; column += 1) {
        current[column] = Math.min(
          current[column - 1] + 1,
          previous[column] + 1,
          previous[column - 1] + (search[row - 1] === candidate[column - 1] ? 0 : 1)
        );
      }
      previous = current;
    }
    const distance = previous[candidate.length];
    return distance <= Math.max(1, Math.ceil(search.length * 0.35))
      ? 2 + distance / search.length
      : 10;
  }));
}

function baseAnimeTitle(title) {
  return String(title || "").replace(/\s+(?:season|cour|part|chapter)\s+\d+.*$/i, "").trim();
}

async function resolveAnimeTmdbId(mediaId, title, format = "TV") {
  const media = await fetchAnimeDetails(mediaId);
  const isMovie = media.format === "MOVIE" || format === "MOVIE";
  const type = isMovie ? "movie" : "tv";
  const apiPath = isMovie ? "/search/movie" : "/search/tv";
  const titleFields = isMovie ? ["title", "original_title"] : ["name", "original_name"];
  const aliases = [...new Set([media.title?.english, media.title?.romaji, media.title?.native, ...(media.synonyms || [])].filter(Boolean))];
  const exactAliases = new Set(aliases.map(normalizedTitle));
  const baseAliases = new Set(aliases.map(baseAnimeTitle).filter(Boolean).map(normalizedTitle));
  const searchNames = [
    title,
    media.title?.english,
    media.title?.romaji,
    media.title?.native,
    ...(media.synonyms || []).slice(0, 2)
  ].filter(Boolean);
  const queries = [...new Set([...searchNames, ...searchNames.map(baseAnimeTitle)].filter(Boolean))].slice(0, 8);
  for (const searchTerm of queries) {
    const results = (await api(apiPath, { query: searchTerm, include_adult: false, language: "en-US" })).results || [];
    const exactMatch = results.find((result) => titleFields.some((field) => exactAliases.has(normalizedTitle(result[field]))));
    if (exactMatch) {
      const seasonMatch = !isMovie && String(title).match(/\bseason\s+(\d+)/i);
      return { id: exactMatch.id, type, season: seasonMatch ? seasonMatch[1] : "1" };
    }
    const baseMatch = results.find((result) => titleFields.some((field) => baseAliases.has(normalizedTitle(baseAnimeTitle(result[field])))));
    if (baseMatch) {
      const seasonMatch = !isMovie && String(title).match(/\bseason\s+(\d+)/i);
      return { id: baseMatch.id, type, season: seasonMatch ? seasonMatch[1] : "1" };
    }
  }
  throw new Error(`Couldn't match “${title}” to a ${isMovie ? "movie" : "TV"} listing for playback.`);
}

function recordAnimeEpisodeStart(mediaId, season, episode) {
  const entry = readAnimePlaybackHistory().find((item) => String(item.id) === String(mediaId));
  if (!entry) return;
  const playEvents = readAnimePlayEvents();
  localStorage.setItem(ANIME_PLAY_EVENTS_KEY, JSON.stringify([{
    id: String(mediaId),
    season: String(season),
    episode: String(episode),
    format: entry.format,
    duration: Number(entry.duration || 0),
    startedAt: Date.now()
  }, ...playEvents].slice(0, 5000)));
}

async function startAnimePlayback(target, historyEntry = null) {
  const mediaId = target.dataset.id;
  const title = target.dataset.title || historyEntry?.title || "Anime";
  const source = target.dataset.source || historyEntry?.source || "anilist";
  showToast("Finding the anime playback listing...");
  try {
    const resolved = historyEntry?.tmdbId
      ? { id: historyEntry.tmdbId, type: historyEntry.type || "tv", season: historyEntry.season || "1" }
      : target.dataset.tmdbId
        ? {
          id: target.dataset.tmdbId,
          type: target.dataset.playerType || "tv",
          season: document.querySelector("#anime-tmdb-season")?.value || target.dataset.season || "1"
        }
        : await resolveAnimeTmdbId(mediaId, title, target.dataset.format);
    const episode = String(target.dataset.episode || historyEntry?.episode
      || document.querySelector("#anime-tmdb-episode")?.value
      || document.querySelector("#anime-episode-select")?.value || "1");
    const animeHistory = readAnimePlaybackHistory();
    const entry = {
      id: String(mediaId),
      tmdbId: String(resolved.id),
      type: resolved.type,
      format: target.dataset.format || historyEntry?.format || "TV",
      title,
      poster_path: target.dataset.poster || historyEntry?.poster_path || "",
      year: target.dataset.year || historyEntry?.year || "",
      vote_average: Number(target.dataset.rating || historyEntry?.vote_average || 0),
      duration: Number(target.dataset.duration || historyEntry?.duration || 0),
      season: String(resolved.season),
      episode,
      source,
      lastWatched: Date.now()
    };
    localStorage.setItem(ANIME_PLAYBACK_HISTORY_KEY, JSON.stringify([entry, ...animeHistory.filter((item) => String(item.id) !== String(mediaId))].slice(0, 20)));
    const playEvents = readAnimePlayEvents();
    localStorage.setItem(ANIME_PLAY_EVENTS_KEY, JSON.stringify([{
      id: String(mediaId),
      season: entry.season,
      episode: entry.episode,
      format: entry.format,
      duration: entry.duration,
      startedAt: entry.lastWatched
    }, ...playEvents].slice(0, 5000)));
    const currentStatus = readAnimeWatchlist().find((item) => String(item.id) === String(mediaId))?.status;
    if (!currentStatus || currentStatus === "PLANNING") {
      saveAnimeWatchlistEntry({
        id: entry.id,
        title: entry.title,
        poster_path: entry.poster_path,
        year: entry.year,
        format: entry.format,
        duration: entry.duration,
        vote_average: entry.vote_average,
        status: "CURRENT"
      });
    }
    const sourceParam = source === "tmdb" ? "&source=tmdb" : "";
    window.location.hash = `#/anime/watch/${encodeURIComponent(mediaId)}?tmdb=${encodeURIComponent(resolved.id)}&media=${resolved.type}&season=${encodeURIComponent(resolved.season)}&episode=${encodeURIComponent(episode)}&title=${encodeURIComponent(title)}${sourceParam}`;
  } catch (error) {
    showToast(error.message || "Anime playback could not be opened.");
  }
}

async function fullscreenAnimePlayer() {
  const player = document.querySelector("#watch-player");
  if (!player?.requestFullscreen) {
    showToast("Fullscreen is unavailable in this browser.");
    return;
  }
  try {
    await player.requestFullscreen();
  } catch (error) {
    showToast(error.message || "The player could not enter fullscreen.");
  }
}

async function renderAnimeWatch(mediaId, tmdbId, mediaType = "tv", requestedSeason = "1", requestedEpisode = "1", requestedTitle = "", source = "") {
  setActiveNav("");
  const historyEntry = readAnimePlaybackHistory().find((item) => String(item.id) === String(mediaId));
  let mediaInfo = null;
  let title = historyEntry?.title || requestedTitle || "Anime";
  try {
    if (source === "tmdb") {
      const details = await fetchTitleDetails(mediaType, tmdbId);
      verifyTmdbAnimeDetails(details, titleOf(details));
      mediaInfo = tmdbAnimeMedia(details, mediaType, mediaId);
    } else {
      mediaInfo = await fetchAnimeDetails(mediaId);
    }
    title = mediaInfo.title?.english || mediaInfo.title?.romaji || mediaInfo.title?.native || title;
  } catch (error) {
    if (source !== "tmdb" && tmdbId && title !== "Anime") {
      try {
        const details = await fetchTitleDetails(mediaType, tmdbId);
        verifyTmdbAnimeDetails(details, title);
        mediaInfo = tmdbAnimeMedia(details, mediaType, mediaId);
        title = mediaInfo.title?.english || title;
        showToast("AniList metadata is unavailable; using TMDB details.");
      } catch (fallbackError) {
        showToast(`AniList metadata failed: ${error.message || "request unavailable"}. TMDB metadata failed: ${fallbackError.message || "request unavailable"}.`);
      }
    } else {
      showToast(error.message || "Anime title details are unavailable.");
    }
  }
  activePlayerServer = 1;
  page.innerHTML = `${mediaInfo?.animeSource === "tmdb" ? animeFallbackNotice("AniList details are unavailable for this title.") : ""}<section class="watch-page anime-watch-page">
    <div class="watch-topbar"><button class="back-link" data-action="back">${icon("back")} Back</button><span class="watch-brand"><img class="brand-mark" src="/android-chrome-192x192.png" alt="" width="21" height="21" /> PRYPLAY <span class="watch-divider">/</span> ${escapeHtml(title)}</span><a href="https://cinesrc.st/docs" target="_blank" rel="noopener noreferrer" class="player-help">Player help ↗</a></div>
    <div class="player-frame"><iframe id="watch-player" src="${watchEmbedUrl(mediaType, tmdbId, requestedSeason, requestedEpisode, activePlayerServer, title)}" data-anime-id="${escapeHtml(mediaId)}" data-type="${escapeHtml(mediaType)}" data-id="${escapeHtml(tmdbId)}" data-season="${escapeHtml(requestedSeason)}" data-episode="${escapeHtml(requestedEpisode)}" data-title="${escapeHtml(title)}" title="${escapeHtml(title)} player" sandbox="allow-scripts allow-same-origin allow-forms allow-presentation" referrerpolicy="no-referrer" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe></div>
    <div class="player-server-controls" role="group" aria-label="Video server"><button class="player-server-button is-active" type="button" data-action="select-player-server" data-server="1" aria-pressed="true">Server 1 · recommended</button><button class="player-server-button" type="button" data-action="select-player-server" data-server="2" aria-pressed="false">Server 2 · Hindi and Other language</button></div>
    ${mediaType === "tv" ? '<div id="anime-watch-controls" class="watch-episode-controls" aria-live="polite"><div class="episode-list-loading"><span class="loader"></span><span>Loading season and episode choices...</span></div></div>' : ""}
    <div class="anime-player-tools"><button class="button button-outline" data-action="anime-fullscreen">Fullscreen (F)</button><button class="button button-outline" type="button" disabled title="Embedded players do not expose casting controls to PRYPLAY">Cast unavailable</button><button class="button button-outline" data-action="share-anime" data-id="${escapeHtml(mediaId)}" data-title="${escapeHtml(title)}" data-watch="true">Share episode</button><p>Space and seek shortcuts, casting, downloads, and adaptive-stream controls are unavailable for these cross-origin embeds.</p></div>
    <div class="player-note"><span>ⓘ</span><p>PRYPLAY does not host video content. Provider playback and any authorization are controlled by the external player.</p></div></section>`;
  if (mediaInfo) updateAnimeSeo(mediaInfo, requestedEpisode);
  else {
    updateAnimeSeo({
      id: mediaId,
      title: { english: title },
      coverImage: { extraLarge: historyEntry?.poster_path || "" },
      format: historyEntry?.format || "TV"
    }, requestedEpisode);
  }
  if (mediaType === "tv") await loadAnimeWatchControls(tmdbId, requestedSeason, requestedEpisode);
}

async function loadAnimeWatchControls(tmdbId, requestedSeason, requestedEpisode) {
  const controls = document.querySelector("#anime-watch-controls");
  if (!controls) return;
  try {
    const show = await api(`/tv/${tmdbId}`);
    const seasons = (show.seasons || []).filter((season) => season.season_number > 0);
    const seasonNumber = seasons.some((season) => String(season.season_number) === String(requestedSeason))
      ? String(requestedSeason)
      : String(seasons[0]?.season_number || 1);
    controls.innerHTML = `<section class="watch-episode-panel"><div class="watch-episode-heading"><span class="eyebrow">EPISODE SELECTOR</span><h2>Choose a season and episode</h2></div><div class="season-picker">
      <label for="anime-watch-season">Season</label><select id="anime-watch-season" data-tmdb-id="${escapeHtml(tmdbId)}">${seasons.map((season) => `<option value="${season.season_number}" ${String(season.season_number) === seasonNumber ? "selected" : ""}>${escapeHtml(season.name)}</option>`).join("")}</select>
      <label for="anime-watch-episode">Episode</label><select id="anime-watch-episode" data-tmdb-id="${escapeHtml(tmdbId)}" data-season="${seasonNumber}"><option>Loading episodes...</option></select>
    </div></section>`;
    await loadAnimeWatchEpisodes(tmdbId, seasonNumber, requestedEpisode);
  } catch (error) {
    controls.innerHTML = `<p class="watch-episode-status">${escapeHtml(error.message || "Season and episode choices are unavailable.")}</p>`;
  }
}

async function loadAnimeWatchEpisodes(tmdbId, seasonNumber, preferredEpisode = "1") {
  const select = document.querySelector("#anime-watch-episode");
  if (!select) return;
  try {
    const season = await api(`/tv/${tmdbId}/season/${seasonNumber}`);
    const episodes = season.episodes || [];
    select.innerHTML = episodes.length
      ? episodes.map((episode) => `<option value="${episode.episode_number}" ${String(episode.episode_number) === String(preferredEpisode) ? "selected" : ""}>Episode ${episode.episode_number} · ${escapeHtml(episode.name || "Untitled")}</option>`).join("")
      : '<option value="1">Episode 1</option>';
    select.dataset.season = seasonNumber;
    updateAnimePlayerEpisode(tmdbId, seasonNumber, select.value || "1");
  } catch (error) {
    select.innerHTML = '<option value="1">Episode 1</option>';
    select.setAttribute("aria-label", `Episode list unavailable: ${error.message}`);
  }
}

function updateAnimePlayerEpisode(tmdbId, season, episode) {
  const player = document.querySelector("#watch-player");
  if (!player) return;
  player.dataset.season = String(season);
  player.dataset.episode = String(episode);
  player.src = watchEmbedUrl(player.dataset.type, tmdbId, season, episode, activePlayerServer, player.dataset.title);
  const history = readAnimePlaybackHistory();
  const entry = history.find((item) => String(item.tmdbId) === String(tmdbId));
  if (entry) {
    entry.season = String(season);
    entry.episode = String(episode);
    entry.lastWatched = Date.now();
    localStorage.setItem(ANIME_PLAYBACK_HISTORY_KEY, JSON.stringify(history));
  }
}

async function renderSeasonDetails(showId, seasonNumber) {
  setActiveNav("");
  setLoading("Gathering season details...");
  try {
    const [show, season] = await Promise.all([
      fetchTitleDetails("tv", showId),
      fetchSeasonDetails(showId, seasonNumber)
    ]);
    const episodes = season.episodes || [];
    const posterPath = season.poster_path || show.poster_path;
    const showMetadata = {
      title: titleOf(show),
      poster: posterPath || "",
      year: yearOf(show),
      rating: Number(season.vote_average || show.vote_average || 0)
    };
    const seasonRating = Number(season.vote_average);
    const showCertification = certificationFor(show, "tv");
    const seasonMeta = [
      detailMetadataCard("Season", season.name || `Season ${seasonNumber}`),
      detailMetadataCard("Release date", season.air_date ? new Date(`${season.air_date}T00:00:00`).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : ""),
      seasonRating > 0 ? detailMetadataCard("Overall score", `${seasonRating.toFixed(1)} / 10`, Number(season.vote_count) > 0 ? `${Number(season.vote_count).toLocaleString()} votes` : "") : "",
      episodes.length ? detailMetadataCard("Episodes", String(episodes.length)) : "",
      showCertification ? detailMetadataCard("Content rating", showCertification.rating, `${showCertification.country} classification`) : "",
      show.networks?.length ? detailMetadataCard("Network", show.networks.map((network) => network.name).filter(Boolean).join(", ")) : ""
    ].filter(Boolean).join("");
    const cast = (season.credits?.cast || show.credits?.cast || []).slice(0, 10);
    const crewMarkup = [
      crewGroupMarkup("Directors", season.credits?.crew?.filter((person) => person.job === "Director") || []),
      crewGroupMarkup("Writers", season.credits?.crew?.filter((person) => ["Writer", "Screenplay", "Story"].includes(person.job)) || []),
      crewGroupMarkup("Producers", season.credits?.crew?.filter((person) => ["Producer", "Executive Producer"].includes(person.job)) || [])
    ].join("");
    const backdrop = imageUrl(season.poster_path || season.images?.posters?.[0]?.file_path || show.backdrop_path, "w1280");
    const firstEpisode = episodes[0];
    page.innerHTML = `<section class="detail-page"><div class="detail-backdrop" style="--detail-image:url('${escapeHtml(backdrop)}')"></div><div class="detail-content">
      <a class="back-link" href="#/tv/${showId}">${icon("back")} Back to ${escapeHtml(titleOf(show))}</a>
      <div class="detail-layout"><div class="detail-poster">${posterPath ? `<img ${responsiveImageAttrs(posterPath, "(max-width: 760px) 25vw, 280px")} alt="${escapeHtml(season.name || `Season ${seasonNumber}`)} poster" loading="eager" decoding="async">` : ""}</div>
      <div class="detail-copy"><span class="eyebrow">SERIES <span class="kicker-divider">/</span> SEASON ${String(seasonNumber).padStart(2, "0")}</span>
      <h1>${escapeHtml(`${titleOf(show)}: ${season.name || `Season ${seasonNumber}`}`)}</h1>
      ${season.overview ? `<p class="overview">${escapeHtml(season.overview)}</p>` : ""}
      <div class="detail-actions"><a class="button button-outline" href="#/tv/${showId}">Series details</a>${firstEpisode ? `<button class="button button-primary" data-action="play-episode-card" data-type="tv" data-id="${showId}" data-season="${seasonNumber}" data-episode="${firstEpisode.episode_number}" data-title="${escapeHtml(showMetadata.title)}" data-poster="${escapeHtml(showMetadata.poster)}" data-year="${escapeHtml(showMetadata.year)}" data-rating="${showMetadata.rating}">${icon("play")} Play season premiere</button>` : ""}</div>
      </div></div>
      ${seasonMeta ? `<div class="movie-metadata-grid season-metadata-grid">${seasonMeta}</div>` : ""}
      ${cast.length ? `<section class="movie-extra-section"><div class="movie-extra-heading"><span class="eyebrow">THE PEOPLE</span><h2>Season cast</h2></div><div class="movie-cast-grid">${cast.map((person) => `<article class="movie-cast-card">${person.profile_path ? `<img src="${escapeHtml(imageUrl(person.profile_path, "w185"))}" alt="${escapeHtml(`${person.name} profile`)}" loading="lazy" decoding="async">` : ""}<div><strong>${personLinkMarkup(person)}</strong>${person.character ? `<span>${escapeHtml(person.character)}</span>` : ""}</div></article>`).join("")}</div></section>` : ""}
      ${crewMarkup ? `<section class="movie-extra-section"><div class="movie-extra-heading"><span class="eyebrow">BEHIND THE SCENES</span><h2>Season credits</h2></div><div class="detail-crew-grid">${crewMarkup}</div></section>` : ""}
      ${detailGalleryMarkup({ ...season, backdrop_path: season.poster_path, poster_path: season.poster_path }, `${titleOf(show)} ${season.name || `Season ${seasonNumber}`}`)}
      <section class="movie-extra-section season-episodes"><div class="movie-extra-heading"><span class="eyebrow">CHAPTERS</span><h2>Episodes</h2></div>${episodes.length ? `<div class="episode-list">${episodes.map((episode) => episodeCardMarkup(episode, showId, seasonNumber, showMetadata)).join("")}</div>` : '<p class="movie-extra-message">No episodes are available for this season.</p>'}</section>
    </div></section>`;
  } catch (error) { setError(error); }
}

async function renderEpisodeDetails(showId, seasonNumber, episodeNumber) {
  setActiveNav("");
  setLoading("Gathering episode details...");
  try {
    const show = await fetchTitleDetails("tv", showId);
    const episode = await api(`/tv/${showId}/season/${seasonNumber}/episode/${episodeNumber}`, {
      append_to_response: "credits,images,videos",
      include_image_language: "en,null"
    });
    const title = episode.name || `Episode ${episodeNumber}`;
    const guestStars = (episode.guest_stars?.length ? episode.guest_stars : episode.credits?.guest_stars || episode.credits?.cast || []).slice(0, 10);
    const episodeCrew = episode.credits?.crew || [];
    const rating = Number(episode.vote_average);
    const runtime = Number(episode.runtime);
    const episodeCertification = certificationFor(show, "tv");
    const metadata = [
      detailMetadataCard("Season & episode", `Season ${seasonNumber} · Episode ${episodeNumber}`),
      episode.air_date ? detailMetadataCard("Air date", new Date(`${episode.air_date}T00:00:00`).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })) : "",
      runtime > 0 ? detailMetadataCard("Runtime", `${runtime} min`) : "",
      rating > 0 ? detailMetadataCard("Overall score", `${rating.toFixed(1)} / 10`, Number(episode.vote_count) > 0 ? `${Number(episode.vote_count).toLocaleString()} votes` : "") : "",
      show.original_language ? detailMetadataCard("Original language", movieLanguageName(show.original_language)) : "",
      episodeCertification ? detailMetadataCard("Content rating", episodeCertification.rating) : "",
      show.networks?.length ? detailMetadataCard("Network", show.networks.map((network) => network.name).filter(Boolean).join(", ")) : "",
      show.genres?.length ? detailMetadataCard("Genres", show.genres.map((genre) => genre.name).join(", ")) : ""
    ].filter(Boolean).join("");
    const showMetadata = {
      title: titleOf(show),
      poster: show.poster_path || "",
      year: yearOf(show),
      rating: Number(show.vote_average || 0)
    };
    const videos = episode.videos?.results || [];
    const trailer = videos.find((video) => video.site === "YouTube" && (video.type === "Trailer" || video.type === "Teaser"));
    const stillPath = episode.still_path;
    page.innerHTML = `<section class="detail-page"><div class="detail-backdrop" style="--detail-image:url('${escapeHtml(imageUrl(stillPath, "w1280"))}')"></div><div class="detail-content">
      <a class="back-link" href="#/tv/${showId}/season/${seasonNumber}">${icon("back")} Back to season</a>
      <div class="detail-layout"><div class="detail-poster">${stillPath ? `<img ${responsiveImageAttrs(stillPath, "(max-width: 760px) 25vw, 280px")} alt="${escapeHtml(`${title} still`)}" loading="eager" decoding="async">` : ""}</div>
      <div class="detail-copy"><span class="eyebrow">${escapeHtml(titleOf(show))} <span class="kicker-divider">/</span> S${String(seasonNumber).padStart(2, "0")} · E${String(episodeNumber).padStart(2, "0")}</span>
      <h1>${escapeHtml(title)}</h1>${episode.overview ? `<p class="overview">${escapeHtml(episode.overview)}</p>` : ""}
      <div class="detail-actions"><button class="button button-primary" data-action="play-episode-card" data-type="tv" data-id="${showId}" data-season="${seasonNumber}" data-episode="${episodeNumber}" data-title="${escapeHtml(showMetadata.title)}" data-poster="${escapeHtml(showMetadata.poster)}" data-year="${escapeHtml(showMetadata.year)}" data-rating="${showMetadata.rating}">${icon("play")} Play episode</button>${trailer ? `<button class="button button-glass" data-action="trailer" data-key="${escapeHtml(trailer.key)}">${icon("play")} Watch trailer</button>` : ""}</div></div></div>
      ${metadata ? `<div class="movie-metadata-grid season-metadata-grid">${metadata}</div>` : ""}
      ${guestStars.length ? `<section class="movie-extra-section"><div class="movie-extra-heading"><span class="eyebrow">GUEST PERFORMANCES</span><h2>Cast</h2></div><div class="movie-cast-grid">${guestStars.map((person) => `<article class="movie-cast-card">${person.profile_path ? `<img src="${escapeHtml(imageUrl(person.profile_path, "w185"))}" alt="${escapeHtml(`${person.name} profile`)}" loading="lazy" decoding="async">` : ""}<div><strong>${personLinkMarkup(person)}</strong>${person.character ? `<span>${escapeHtml(person.character)}</span>` : ""}</div></article>`).join("")}</div></section>` : ""}
      ${crewGroupMarkup("Episode crew", episodeCrew.filter((person) => ["Director", "Writer", "Screenplay", "Producer"].includes(person.job))) ? `<section class="movie-extra-section"><div class="movie-extra-heading"><span class="eyebrow">BEHIND THE SCENES</span><h2>Episode credits</h2></div><div class="detail-crew-grid">${["Director", "Writer", "Screenplay", "Producer"].map((job) => crewGroupMarkup(job, episodeCrew.filter((person) => person.job === job))).join("")}</div></section>` : ""}
      ${detailGalleryMarkup({ ...episode, poster_path: stillPath }, title)}
    </div></section>`;
  } catch (error) { setError(error); }
}

async function loadGenreRecommendations(type, id, genres, container = document.querySelector("#detail-recommendations")) {
  if (!container) return;
  const genreIds = genres.map((genre) => genre.id).filter(Boolean);
  if (!genreIds.length) return;
  const genreName = genres[0].name;
  container.innerHTML = `<section class="content-row"><div class="section-heading"><div><span class="eyebrow">MORE IN THIS GENRE</span><h2>More ${escapeHtml(genreName)}</h2></div></div><div class="recommendation-state"><span class="loader"></span><span>Finding more ${escapeHtml(genreName)} ${type === "tv" ? "shows" : "movies"}...</span></div></section>`;
  try {
    const data = await api(`/discover/${type}`, {
      with_genres: genreIds.join("|"),
      sort_by: "popularity.desc",
      "vote_count.gte": 50,
      page: 1
    });
    if (!container.isConnected) return;
    const recommendations = (data.results || []).filter((item) => String(item.id) !== String(id));
    container.innerHTML = recommendations.length
      ? rowMarkup(`More ${genreName}`, recommendations, type)
      : `<section class="content-row"><div class="section-heading"><div><span class="eyebrow">MORE IN THIS GENRE</span><h2>More ${escapeHtml(genreName)}</h2></div></div><p class="recommendation-state">There aren't any more ${type === "tv" ? "shows" : "movies"} in this genre right now.</p></section>`;
  } catch (error) {
    if (!container.isConnected) return;
    container.innerHTML = `<section class="content-row"><div class="section-heading"><div><span class="eyebrow">MORE IN THIS GENRE</span><h2>More ${escapeHtml(genreName)}</h2></div></div><p class="recommendation-state recommendation-error">Genre suggestions couldn't be loaded: ${escapeHtml(error.message || "Please try again in a moment.")}</p></section>`;
  }
}

async function loadEpisodes(showId, seasonNumber) {
  const select = document.querySelector("#episode-select");
  const episodeList = document.querySelector("#episode-list");
  const episodeCount = document.querySelector("#episode-count");
  const seasonSummary = document.querySelector("#season-detail-summary");
  const seasonDetailsLink = document.querySelector("#season-details-link");
  if (!select || !episodeList) return;
  const requestToken = ++episodeRequestToken;
  select.innerHTML = "<option>Loading episodes...</option>";
  episodeList.innerHTML = '<div class="episode-list-loading"><span class="loader"></span><span>Loading episodes...</span></div>';
  if (episodeCount) episodeCount.textContent = "";
  try {
    const season = await fetchSeasonDetails(showId, seasonNumber);
    if (requestToken !== episodeRequestToken || !select.isConnected || Number(document.querySelector("#season-select")?.value) !== Number(seasonNumber)) return;
    const episodes = season.episodes || [];
    if (seasonDetailsLink) seasonDetailsLink.href = `#/tv/${showId}/season/${seasonNumber}`;
    if (seasonSummary) {
      const score = Number(season.vote_average);
      const poster = season.poster_path;
      seasonSummary.innerHTML = `${poster ? `<button type="button" class="season-artwork" data-action="image-preview" data-image-path="${escapeHtml(poster)}" data-caption="${escapeHtml(season.name || `Season ${seasonNumber}`)}"><img src="${escapeHtml(imageUrl(poster, "w342"))}" alt="${escapeHtml(season.name || `Season ${seasonNumber}`)} artwork" loading="lazy" decoding="async"></button>` : ""}
        <div class="season-summary-copy">${season.air_date ? `<span class="movie-metadata-note">Premiered ${escapeHtml(new Date(`${season.air_date}T00:00:00`).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }))}</span>` : ""}
        ${score > 0 ? `<strong class="season-summary-score">${score.toFixed(1)} / 10${Number(season.vote_count) > 0 ? ` · ${Number(season.vote_count).toLocaleString()} votes` : ""}</strong>` : ""}
        ${season.overview ? `<p>${escapeHtml(season.overview)}</p>` : ""}</div>`;
    }
    select.innerHTML = episodes.map((episode) => `<option value="${episode.episode_number}">E${String(episode.episode_number).padStart(2, "0")} · ${escapeHtml(episode.name)}</option>`).join("") || "<option value='1'>Episode 1</option>";
    if (episodeCount) episodeCount.textContent = `${episodes.length} ${episodes.length === 1 ? "episode" : "episodes"}`;
    const showMetadata = {
      title: document.querySelector(".detail-copy h1")?.textContent || "",
      poster: document.querySelector(".detail-poster img")?.getAttribute("src")?.match(/\/w\d+(\/.*)$/)?.[1] || "",
      year: document.querySelector(".detail-copy .eyebrow")?.textContent.match(/\b(19|20)\d{2}\b/)?.[0] || "",
      rating: Number(document.querySelector(".detail-facts .rating")?.textContent.match(/\d+(?:\.\d+)?/)?.[0] || 0)
    };
    episodeList.innerHTML = episodes.length
      ? episodes.map((episode) => episodeCardMarkup(episode, showId, seasonNumber, showMetadata)).join("")
      : '<p class="episode-list-empty">No episodes are available for this season.</p>';
  } catch (error) {
    if (requestToken !== episodeRequestToken || !select.isConnected) return;
    select.innerHTML = "<option value='1'>Episode 1</option>";
    episodeList.innerHTML = `<p class="episode-list-error">${escapeHtml(error.message || "Episodes could not be loaded.")}</p>`;
  }
}

function episodeCardMarkup(episode, showId, seasonNumber, showMetadata) {
  const episodeNumber = Number(episode.episode_number);
  const thumbnail = episode.still_path;
  const runtime = Number(episode.runtime);
  const duration = runtime > 0 ? `${runtime} min` : "";
  const summary = episode.overview?.trim() || "";
  const number = String(episodeNumber).padStart(2, "0");
  const guestStars = (episode.guest_stars || []).slice(0, 3);
  const airDate = episode.air_date ? new Date(`${episode.air_date}T00:00:00`).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "";
  const rating = Number(episode.vote_average);
  const metadata = [airDate, duration, rating > 0 ? `${rating.toFixed(1)} / 10` : ""].filter(Boolean).join(" · ");
  return `<div class="episode-entry"><button class="episode-card" type="button" data-action="play-episode-card" data-type="tv" data-id="${showId}" data-season="${seasonNumber}" data-episode="${episodeNumber}" data-title="${escapeHtml(showMetadata.title)}" data-poster="${escapeHtml(showMetadata.poster)}" data-year="${escapeHtml(showMetadata.year)}" data-rating="${Number(showMetadata.rating || 0)}" aria-label="Play episode ${number}: ${escapeHtml(episode.name || `Episode ${episodeNumber}`)}">
    <span class="episode-thumbnail">${thumbnail ? `<img ${responsiveImageAttrs(thumbnail, "(max-width: 480px) 36vw, 27vw", ["w185", "w342", "w500"])} alt="" loading="lazy" decoding="async">` : '<span class="episode-thumbnail-fallback">PRY<span>PLAY</span></span>'}<span class="episode-play-overlay">${icon("play")}</span><span class="episode-number">E${number}</span></span>
    <span class="episode-card-copy"><span class="episode-card-topline"><span>EPISODE ${number}</span><span class="episode-duration">${escapeHtml(duration)}</span></span><span class="episode-card-title">${escapeHtml(episode.name || `Episode ${episodeNumber}`)}</span>${summary ? `<span class="episode-card-description">${escapeHtml(summary)}</span>` : ""}</span>
  </button><div class="episode-entry-meta">${metadata ? `<span>${escapeHtml(metadata)}</span>` : ""}${guestStars.length ? `<span>Guest stars: ${guestStars.map((person) => personLinkMarkup(person)).join(", ")}</span>` : ""}<a href="#/tv/${showId}/season/${seasonNumber}/episode/${episodeNumber}">Episode details <span aria-hidden="true">→</span></a></div></div>`;
}

function watchEmbedUrl(type, id, season = "1", episode = "1", server = 1, title = "") {
  if (Number(server) === 1) {
    return type === "tv"
      ? `https://cinesrc.st/embed/tv/${encodeURIComponent(id)}?s=${encodeURIComponent(season)}&e=${encodeURIComponent(episode)}`
      : `https://cinesrc.st/embed/movie/${encodeURIComponent(id)}`;
  }

  const path = type === "tv"
    ? `/embed/tv/${encodeURIComponent(id)}/${encodeURIComponent(season)}/${encodeURIComponent(episode)}`
    : `/embed/movie/${encodeURIComponent(id)}`;
  const params = new URLSearchParams({
    brand: "PRYPLAY",
    brandLogo: PRYPLAY_LOGO_URL,
    watermark: "1"
  });
  if (title) params.set("title", title);
  return `${VIDRIFT_ORIGIN}${path}?${params.toString()}`;
}

function renderWatch(type, id, season = "1", episode = "1") {
  setActiveNav("");
  season = season || "1";
  episode = episode || "1";
  activePlayerServer = 1;
  const historyEntry = readPlaybackHistory().find((item) => item.type === type && String(item.id) === String(id));
  const title = historyEntry?.title || "";
  page.innerHTML = `
    <section class="watch-page">
      <div class="watch-topbar">
        <button class="back-link" data-action="back">${icon("back")} Back</button>
        <span class="watch-brand"><img class="brand-mark" src="/android-chrome-192x192.png" alt="" width="21" height="21" /> PRYPLAY <span class="watch-divider">/</span> PLAYER</span>
        <a href="https://cinesrc.st/docs" target="_blank" rel="noopener noreferrer" class="player-help">Player help ↗</a>
      </div>
      <div class="player-frame">
        <iframe id="watch-player" src="${watchEmbedUrl(type, id, season, episode, activePlayerServer, title)}" data-type="${escapeHtml(type)}" data-id="${escapeHtml(id)}" data-season="${escapeHtml(season)}" data-episode="${escapeHtml(episode)}" data-title="${escapeHtml(title)}" title="Video player" sandbox="allow-scripts allow-same-origin allow-forms allow-presentation" referrerpolicy="no-referrer" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe>
      </div>
      <div class="player-server-controls" role="group" aria-label="Video server">
        <button class="player-server-button is-active" type="button" data-action="select-player-server" data-server="1" aria-pressed="true">Server 1 · recommended</button>
        <button class="player-server-button" type="button" data-action="select-player-server" data-server="2" aria-pressed="false">Server 2 · Hindi and Other language</button>
      </div>
      <p class="player-server-hint">Server 1 is recommended. Server 2 provides Hindi and other-language playback. Availability, advertising, and player behavior are controlled by each third-party provider.</p>
      ${type === "tv" ? '<div id="watch-episode-controls" class="watch-episode-controls" aria-live="polite"><div class="episode-list-loading"><span class="loader"></span><span>Loading episode choices...</span></div></div>' : ""}
      <div class="player-note"><span>ⓘ</span><p>PRYPLAY does not host video content.</p></div>
    </section>
    <div id="watch-recommendations" class="detail-recommendations" aria-live="polite"></div>`;
  loadWatchMetadata(type, id, season, episode);
}

async function loadWatchMetadata(type, id, seasonNumber, episodeNumber) {
  const recommendationContainer = document.querySelector("#watch-recommendations");
  try {
    const item = await api(`/${type}/${id}`);
    if (!recommendationContainer?.isConnected) return;
    const player = document.querySelector("#watch-player");
    if (player?.dataset.id === String(id) && !player.dataset.title) {
      player.dataset.title = titleOf(item);
      if (activePlayerServer === 2) {
        player.src = watchEmbedUrl(type, id, player.dataset.season, player.dataset.episode, activePlayerServer, player.dataset.title);
      }
    }
    const currentSeason = player?.dataset.season || seasonNumber;
    const currentEpisode = player?.dataset.episode || episodeNumber;
    loadGenreRecommendations(type, id, item.genres || [], recommendationContainer);
    if (type === "tv") await renderWatchEpisodeControls(item, id, currentSeason, currentEpisode);
  } catch (error) {
    if (recommendationContainer?.isConnected) {
      recommendationContainer.innerHTML = `<section class="content-row"><p class="recommendation-state recommendation-error">Suggestions couldn't be loaded: ${escapeHtml(error.message || "Please try again in a moment.")}</p></section>`;
    }
    const controls = document.querySelector("#watch-episode-controls");
    if (controls?.isConnected) {
      controls.innerHTML = `<p class="watch-episode-error">${escapeHtml(error.message || "Episode choices couldn't be loaded.")}</p>`;
    }
  }
}

async function renderWatchEpisodeControls(show, showId, requestedSeason, requestedEpisode) {
  const controls = document.querySelector("#watch-episode-controls");
  if (!controls?.isConnected) return;
  const seasons = (show.seasons || []).filter((item) => Number.isInteger(item.season_number) && item.season_number >= 0);
  if (!seasons.length) {
    controls.innerHTML = "";
    return;
  }
  const selectedSeason = seasons.find((item) => item.season_number === Number(requestedSeason))
    || seasons.find((item) => item.season_number === 1)
    || seasons[0];
  const seasonNumber = selectedSeason.season_number;
  try {
    const season = await fetchSeasonDetails(showId, seasonNumber);
    if (!controls.isConnected) return;
    const episodes = season.episodes || [];
    const hasSeasonChoices = seasons.length > 1;
    const hasEpisodeChoices = episodes.length > 1;
    if (!hasSeasonChoices && !hasEpisodeChoices) {
      controls.innerHTML = "";
      if (episodes.length) selectWatchEpisode(showId, seasonNumber, episodes[0].episode_number);
      return;
    }
    const episode = episodes.find((item) => Number(item.episode_number) === Number(requestedEpisode)) || episodes[0];
    controls.innerHTML = `<section class="watch-episode-panel"><div class="watch-episode-heading"><span class="eyebrow">KEEP WATCHING</span><h2>Change season or episode</h2></div><div class="season-picker">${hasSeasonChoices ? `<label for="watch-season-select">Season</label><select id="watch-season-select" data-show-id="${escapeHtml(showId)}" data-active-season="${seasonNumber}">${seasons.map((item) => `<option value="${item.season_number}">${escapeHtml(item.name)}</option>`).join("")}</select>` : ""}${hasEpisodeChoices || hasSeasonChoices ? `<label for="watch-episode-select">Episode</label><select id="watch-episode-select" data-show-id="${escapeHtml(showId)}" data-season-number="${seasonNumber}"></select>` : ""}</div><p id="watch-episode-status" class="watch-episode-status" aria-live="polite"></p></section>`;
    const seasonSelect = document.querySelector("#watch-season-select");
    if (seasonSelect) seasonSelect.value = String(seasonNumber);
    if (hasEpisodeChoices || hasSeasonChoices) {
      const episodeSelect = document.querySelector("#watch-episode-select");
      episodeSelect.innerHTML = episodes.length
        ? episodes.map((item) => `<option value="${item.episode_number}">E${String(item.episode_number).padStart(2, "0")} · ${escapeHtml(item.name || `Episode ${item.episode_number}`)}</option>`).join("")
        : '<option value="">No episodes available</option>';
      episodeSelect.dataset.seasonNumber = String(seasonNumber);
      episodeSelect.disabled = episodes.length < 2;
      if (!episodes.length) document.querySelector("#watch-episode-status").textContent = "No episodes are available in this season.";
      if (episode) {
        episodeSelect.value = String(episode.episode_number);
        if (Number(requestedSeason) !== Number(seasonNumber) || Number(requestedEpisode) !== Number(episode.episode_number)) {
          selectWatchEpisode(showId, seasonNumber, episode.episode_number);
        }
      }
    } else {
      const selectedEpisode = episode?.episode_number || 1;
      if (Number(requestedSeason) !== Number(seasonNumber) || Number(requestedEpisode) !== Number(selectedEpisode)) {
        selectWatchEpisode(showId, seasonNumber, selectedEpisode);
      }
    }
  } catch (error) {
    if (controls.isConnected) {
      controls.innerHTML = `<p class="watch-episode-error">${escapeHtml(error.message || "Episode choices couldn't be loaded.")}</p>`;
    }
  }
}

async function loadWatchEpisodes(showId, seasonNumber, preferredEpisode = "1") {
  const seasonSelect = document.querySelector("#watch-season-select");
  const episodeSelect = document.querySelector("#watch-episode-select");
  const status = document.querySelector("#watch-episode-status");
  if (!episodeSelect) return;
  const requestToken = ++watchEpisodeRequestToken;
  const previousSeason = seasonSelect?.dataset.activeSeason || episodeSelect.dataset.seasonNumber;
  const previousOptions = episodeSelect.innerHTML;
  const previousEpisode = episodeSelect.value;
  const previousDisabled = episodeSelect.disabled;
  episodeSelect.disabled = true;
  episodeSelect.innerHTML = "<option>Loading episodes...</option>";
  if (status) status.textContent = "";
  try {
    const season = await fetchSeasonDetails(showId, seasonNumber);
    if (requestToken !== watchEpisodeRequestToken || !episodeSelect.isConnected) return;
    const episodes = season.episodes || [];
    if (!episodes.length) {
      if (seasonSelect) seasonSelect.value = previousSeason;
      if (status) status.textContent = "No episodes are available for this season.";
      episodeSelect.innerHTML = previousOptions;
      episodeSelect.value = previousEpisode;
      episodeSelect.disabled = previousDisabled;
      return;
    }
    episodeSelect.innerHTML = episodes.map((item) => `<option value="${item.episode_number}">E${String(item.episode_number).padStart(2, "0")} · ${escapeHtml(item.name || `Episode ${item.episode_number}`)}</option>`).join("");
    const episode = episodes.find((item) => Number(item.episode_number) === Number(preferredEpisode)) || episodes[0];
    episodeSelect.value = String(episode.episode_number);
    episodeSelect.dataset.seasonNumber = String(seasonNumber);
    episodeSelect.disabled = episodes.length < 2;
    if (seasonSelect) {
      seasonSelect.dataset.activeSeason = String(seasonNumber);
      seasonSelect.value = String(seasonNumber);
    }
    selectWatchEpisode(showId, seasonNumber, episode.episode_number);
  } catch (error) {
    if (requestToken !== watchEpisodeRequestToken || !episodeSelect.isConnected) return;
    if (seasonSelect) seasonSelect.value = previousSeason;
    episodeSelect.innerHTML = previousOptions;
    episodeSelect.value = previousEpisode;
    episodeSelect.disabled = previousDisabled;
    if (status) status.textContent = error.message || "Episode choices couldn't be loaded.";
  }
}

function selectWatchEpisode(showId, seasonNumber, episodeNumber) {
  const player = document.querySelector("#watch-player");
  if (player) {
    player.dataset.season = String(seasonNumber);
    player.dataset.episode = String(episodeNumber);
    player.src = watchEmbedUrl("tv", showId, seasonNumber, episodeNumber, activePlayerServer, player.dataset.title);
  }
  updateWatchEpisodeHistory(showId, seasonNumber, episodeNumber);
}

function updateWatchEpisodeHistory(showId, seasonNumber, episodeNumber) {
  const hash = `#/watch/tv/${encodeURIComponent(showId)}?season=${encodeURIComponent(seasonNumber)}&episode=${encodeURIComponent(episodeNumber)}`;
  window.history.replaceState(window.history.state, "", hash);
  const historyItems = readPlaybackHistory();
  const historyIndex = historyItems.findIndex((item) => item.type === "tv" && String(item.id) === String(showId));
  if (historyIndex >= 0) {
    const [entry] = historyItems.splice(historyIndex, 1);
    historyItems.unshift({ ...entry, season: String(seasonNumber), episode: String(episodeNumber), lastWatched: Date.now() });
    localStorage.setItem(PLAYBACK_HISTORY_KEY, JSON.stringify(historyItems));
  }
}

function selectPlayerServer(server) {
  const player = document.querySelector("#watch-player");
  if (!player || ![1, 2].includes(Number(server))) return;
  activePlayerServer = Number(server);
  if (activePlayerServer === 1) {
    player.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-presentation");
    player.setAttribute("referrerpolicy", "no-referrer");
  } else {
    player.removeAttribute("sandbox");
    player.removeAttribute("referrerpolicy");
  }
  player.src = watchEmbedUrl(
    player.dataset.type,
    player.dataset.id,
    player.dataset.season,
    player.dataset.episode,
    activePlayerServer,
    player.dataset.title
  );
  document.querySelectorAll(".player-server-button").forEach((button) => {
    const isActive = Number(button.dataset.server) === activePlayerServer;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
  const helpLink = document.querySelector(".player-help");
  if (helpLink) helpLink.href = activePlayerServer === 1 ? "https://cinesrc.st/docs" : "https://vidrift.net/docs";
}

function handleVidriftMessage(event) {
  if (event.origin !== VIDRIFT_ORIGIN) return;
  const player = document.querySelector("#watch-player");
  const message = event.data;
  if (event.source !== player?.contentWindow || message?.type !== "vidrift:episode") return;
  if (message.mediaType !== "tv" || String(message.tmdbId) !== player.dataset.id) return;
  const season = Number(message.season);
  const episode = Number(message.episode);
  if (!Number.isInteger(season) || season < 0 || !Number.isInteger(episode) || episode < 1) return;
  player.dataset.season = String(season);
  player.dataset.episode = String(episode);
  updateWatchEpisodeHistory(player.dataset.id, season, episode);
  void syncWatchEpisodeControlsFromVidrift(player, season, episode);
}

async function syncWatchEpisodeControlsFromVidrift(player, season, episode) {
  const seasonSelect = document.querySelector("#watch-season-select");
  if (seasonSelect?.querySelector(`option[value="${season}"]`)) {
    seasonSelect.value = String(season);
    seasonSelect.dataset.activeSeason = String(season);
  }
  const episodeSelect = document.querySelector("#watch-episode-select");
  if (!episodeSelect) return;
  const requestToken = ++watchEpisodeRequestToken;
  episodeSelect.dataset.seasonNumber = String(season);
  episodeSelect.innerHTML = `<option value="${episode}">E${String(episode).padStart(2, "0")} · Episode ${episode}</option>`;
  episodeSelect.value = String(episode);
  episodeSelect.disabled = false;
  const status = document.querySelector("#watch-episode-status");
  if (status) status.textContent = "";

  try {
    const seasonData = await fetchSeasonDetails(player.dataset.id, season);
    if (requestToken !== watchEpisodeRequestToken
      || !episodeSelect.isConnected
      || player !== document.querySelector("#watch-player")
      || player.dataset.season !== String(season)
      || player.dataset.episode !== String(episode)) return;
    const episodes = [...(seasonData.episodes || [])];
    if (!episodes.some((item) => Number(item.episode_number) === episode)) {
      episodes.unshift({ episode_number: episode, name: `Episode ${episode}` });
    }
    episodeSelect.innerHTML = episodes.map((item) => `<option value="${item.episode_number}">E${String(item.episode_number).padStart(2, "0")} · ${escapeHtml(item.name || `Episode ${item.episode_number}`)}</option>`).join("");
    episodeSelect.value = String(episode);
    episodeSelect.disabled = episodes.length < 2;
  } catch (error) {
    if (requestToken === watchEpisodeRequestToken && status?.isConnected) {
      status.textContent = error.message || "Episode choices couldn't be loaded.";
    }
  }
}

window.addEventListener("message", handleVidriftMessage);

function openTrailer(key) {
  modalRoot.innerHTML = `<div class="modal-backdrop" data-dismiss-modal><section class="modal trailer-modal" role="dialog" aria-modal="true" aria-label="Movie trailer"><button class="modal-close" data-dismiss-modal aria-label="Close">${icon("close")}</button><div class="trailer-frame"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?autoplay=1" title="Trailer" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div></section></div>`;
}

function openImagePreview(path, caption) {
  if (!path) return;
  modalRoot.innerHTML = `<div class="modal-backdrop" data-dismiss-modal><section class="image-preview-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(caption || "Image preview")}"><button class="modal-close" data-dismiss-modal aria-label="Close image preview">${icon("close")}</button><img src="${escapeHtml(imageUrl(path, "original"))}" alt="${escapeHtml(caption || "Image preview")}"><p>${escapeHtml(caption || "")}</p></section></div>`;
}

function openSettings() {
  modalRoot.innerHTML = `<div class="modal-backdrop" data-dismiss-modal><section class="modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title"><button class="modal-close" data-dismiss-modal aria-label="Close">${icon("close")}</button><span class="eyebrow">PERSONALIZE YOUR EXPERIENCE</span><h2 id="settings-title">Connect to TMDB</h2><p>PRYPLAY uses your TMDB API key to bring in live movie and TV data. Get a free key from your <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">TMDB account settings</a>.</p><form id="api-key-form"><label for="api-key-input">TMDB API key (v3 auth)</label><input id="api-key-input" type="password" placeholder="Paste your API key" autocomplete="off" value="${escapeHtml(apiKey)}" required><div class="settings-actions"><button type="button" class="button button-outline" data-dismiss-modal>Cancel</button><button type="submit" class="button button-primary">Save key</button></div></form><small>Your key is stored only in this browser's local storage.</small></section></div>`;
  document.querySelector("#api-key-input")?.focus();
}
window.openSettings = openSettings;

function watchItem(type, id, season, episode, metadata = {}) {
  const history = readPlaybackHistory();
  const previous = history.find((item) => item.type === type && String(item.id) === String(id)) || {};
  const entry = {
    ...previous,
    id: String(id),
    type,
    title: metadata.title || previous.title || "",
    poster_path: metadata.poster || previous.poster_path || "",
    release_date: metadata.year || previous.release_date || "",
    vote_average: Number(metadata.rating || previous.vote_average || 0),
    season: type === "tv" ? String(season || previous.season || "1") : "",
    episode: type === "tv" ? String(episode || previous.episode || "1") : "",
    lastWatched: Date.now()
  };
  const nextHistory = [entry, ...history.filter((item) => !(item.type === type && String(item.id) === String(id)))].slice(0, 20);
  localStorage.setItem(PLAYBACK_HISTORY_KEY, JSON.stringify(nextHistory));
  if (type === "tv") {
    const seasonNumber = entry.season;
    const episodeNumber = entry.episode;
    window.location.hash = `#/watch/tv/${id}?season=${seasonNumber}&episode=${episodeNumber}`;
  } else {
    window.location.hash = `#/watch/movie/${id}`;
  }
}

function renderInformationPage(path) {
  const details = INFORMATION_PAGES[path];
  if (!details) {
    renderNotFound();
    return;
  }
  page.innerHTML = `<article class="information-page">
    <header class="information-page-header">
      <a class="information-back-link" href="#/">← Back to PRYPLAY</a>
      <span class="eyebrow">${details.eyebrow}</span>
      <h1>${details.title}</h1>
      <p>${details.intro}</p>
    </header>
    <div class="information-page-sections">${details.sections.map((section) => `<section class="information-section"><h2>${section.title}</h2>${section.body}</section>`).join("")}</div>
  </article>`;
}

function isKnownRoute(path) {
  return ["/", "/movies", "/tv", "/genres", "/search", "/favorites", "/watchlist", "/history", "/download", ...Object.keys(INFORMATION_PAGES)].includes(path)
    || ["/anime", "/anime/search", "/anime/categories", "/anime/schedule", "/anime/library", "/anime/stats", "/anime/shared-list"].includes(path)
    || /^\/anime\/category\/[a-z0-9-]+$/i.test(path)
    || /^\/anime\/(?:\d+|tmdb-(?:movie|tv)-\d+)$/.test(path)
    || /^\/anime\/watch\/(?:\d+|tmdb-(?:movie|tv)-\d+)$/.test(path)
    || /^\/language\/[a-z]{2,3}$/i.test(path)
    || /^\/genre\/\d+$/.test(path)
    || /^\/watch\/(?:movie|tv)\/\d+$/.test(path)
    || /^\/tv\/\d+\/season\/\d+$/.test(path)
    || /^\/tv\/\d+\/season\/\d+\/episode\/\d+$/.test(path)
    || /^\/(?:movie|tv)\/\d+$/.test(path);
}

function navigate() {
  stopHeroAutoplay();
  document.querySelector("#main-nav").classList.remove("nav-open");
  document.querySelector("#mobile-menu-toggle").setAttribute("aria-expanded", "false");
  closeProfileMenu();
  languageNav.classList.remove("language-open");
  languageTrigger.setAttribute("aria-expanded", "false");
  const [rawPath, rawQuery = ""] = window.location.hash.slice(1).split("?");
  let path = rawPath || "/";
  const query = new URLSearchParams(rawQuery);
  const animePath = path === "/anime" || path.startsWith("/anime/") && (
    path === "/anime/search" || path === "/anime/categories" || path === "/anime/schedule"
    || path === "/anime/library" || path === "/anime/stats" || path === "/anime/shared-list"
    || /^\/anime\/category\/[a-z0-9-]+$/i.test(path) || /^\/anime\/(?:\d+|tmdb-(?:movie|tv)-\d+)$/.test(path) || /^\/anime\/watch\/(?:\d+|tmdb-(?:movie|tv)-\d+)$/.test(path)
  );
  if (animePath && !animeMode) {
    const preferences = { ...readWebsitePreferences(), animeMode: true };
    try {
      localStorage.setItem(WEBSITE_PREFERENCES_KEY, JSON.stringify(preferences));
    } catch (error) {
      console.error("Unable to save the Anime Mode preference:", error);
    }
    applyWebsitePreferences(preferences);
    syncAnimeModeToggle();
  }
  if (animeMode && !animePath) {
    window.location.hash = "#/anime";
    return;
  }
  if (animePath) {
    resetAnimeSeo();
    const animeTitles = {
      "/anime": "Anime discovery",
      "/anime/search": "Anime search",
      "/anime/categories": "Anime genres",
      "/anime/schedule": "Anime airing schedule",
      "/anime/library": "My anime",
      "/anime/stats": "Anime statistics",
      "/anime/shared-list": "Shared anime list"
    };
    document.title = `${animeTitles[path] || "Anime"} — PRYPLAY`;
    updateMeta('meta[name="description"]', "Discover anime with AniList-powered search, categories, schedules, reviews, and personal watchlists.");
  } else {
    resetAnimeSeo();
    document.title = path in INFORMATION_PAGES
      ? `${INFORMATION_PAGES[path].title} — PRYPLAY`
      : "PRYPLAY — Stories worth staying in for";
  }
  if (!isKnownRoute(path)) {
    renderNotFound();
    dismissSplashScreen();
    return;
  }
  if (!navigator.onLine && !animePath) {
    renderNetworkError();
    dismissSplashScreen();
    return;
  }
  if (path === "/anime") renderAnimeHome();
  else if (path === "/anime/search") renderAnimeSearch(query.get("q") || "", {
    genre: query.get("genre") || "",
    year: query.get("year") || "",
    studio: query.get("studio") || "",
    rating: query.get("rating") || "",
    status: query.get("status") || ""
  });
  else if (path === "/anime/categories") renderAnimeCategories();
  else if (path.startsWith("/anime/category/")) renderAnimeCategory(path.split("/")[3]);
  else if (path === "/anime/schedule") renderAnimeSchedule();
  else if (path === "/anime/library") renderAnimeLibrary(query.get("status") || "");
  else if (path === "/anime/stats") renderAnimeStats();
  else if (path === "/anime/shared-list") renderAnimeSharedList(query.get("ids") || "");
  else if (path.startsWith("/anime/watch/")) renderAnimeWatch(path.split("/")[3], query.get("tmdb") || "", query.get("media") || "tv", query.get("season") || "1", query.get("episode") || "1", query.get("title") || "", query.get("source") || "");
  else if (path.startsWith("/anime/")) renderAnimeDetails(path.split("/")[2], {
    title: query.get("title") || "",
    source: query.get("source") || "",
    tmdbId: query.get("tmdb") || "",
    mediaType: query.get("media") || "tv"
  });
  else if (path === "/" || path === "") renderHome();
  else if (path === "/movies") renderCollection("movie");
  else if (path === "/tv") renderCollection("tv");
  else if (path === "/genres") renderGenres();
  else if (path === "/download") renderDownloadPage();
  else if (path === "/favorites") renderLocalLibrary("favorites");
  else if (path === "/watchlist") renderLocalLibrary("watchlist");
  else if (path === "/history") renderLocalLibrary("history");
  else if (path in INFORMATION_PAGES) renderInformationPage(path);
  else if (path.startsWith("/language/")) renderLanguage(path.split("/")[2], query.get("name") || "Language");
  else if (path === "/search") {
    const term = query.get("q") || "";
    searchInput.value = term;
    renderSearch(term);
  } else if (path.startsWith("/genre/")) renderGenre(path.split("/")[2], query.get("name") || "Genre", 1, query.get("tv") || "", query.get("media") || "all", query.get("sort") || "popularity.desc");
  else if (path.startsWith("/watch/")) {
    const [, , type, id] = path.split("/");
    renderWatch(type, id, query.get("season"), query.get("episode"));
  } else if (path.startsWith("/tv/") && path.split("/").length === 7) {
    const [, , showId, , seasonNumber, , episodeNumber] = path.split("/");
    renderEpisodeDetails(showId, seasonNumber, episodeNumber);
  } else if (path.startsWith("/tv/") && path.split("/").length === 5) {
    const [, , showId, , seasonNumber] = path.split("/");
    renderSeasonDetails(showId, seasonNumber);
  } else if (path.startsWith("/movie/") || path.startsWith("/tv/")) {
    const [type, id] = path.slice(1).split("/");
    renderDetails(type, id);
  } else renderNotFound();
  dismissSplashScreen();
}

async function completeAniListOAuthCallback() {
  const callbackUrl = new URL(window.location.href);
  const code = callbackUrl.searchParams.get("code");
  const state = callbackUrl.searchParams.get("state");
  const oauthError = callbackUrl.searchParams.get("error");
  if (!code && !state && !oauthError) return;

  callbackUrl.searchParams.delete("code");
  callbackUrl.searchParams.delete("state");
  callbackUrl.searchParams.delete("error");
  callbackUrl.searchParams.delete("error_description");
  window.history.replaceState(window.history.state, "", `${callbackUrl.pathname}${callbackUrl.search}${callbackUrl.hash}`);

  if (oauthError) {
    showToast("AniList authorization was not completed.");
    return;
  }
  if (!code || !state) {
    showToast("AniList authorization could not be validated. Please try again.");
    return;
  }

  try {
    const response = await fetch("/api/anilist/callback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, state })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "AniList account connection failed.");
    showToast("AniList account connected.");
  } catch (error) {
    showToast(error.message || "AniList account connection failed.");
  }
}

function dismissSplashScreen() {
  if (!splashScreen || splashScreen.classList.contains("is-hidden")) return;
  window.setTimeout(() => {
    splashScreen.classList.add("is-hidden");
    splashScreen.setAttribute("aria-hidden", "true");
  }, 5000);
}

document.addEventListener("click", async (event) => {
  const target = event.target.closest("[data-action], [data-scroll], [data-dismiss-modal], [data-hero], [data-search-index]");
  if (!target) return;
  if (target.dataset.searchIndex !== undefined) {
    selectSearchSuggestion(Number(target.dataset.searchIndex));
    return;
  }
  if (target.hasAttribute("data-dismiss-modal")) {
    if (target.dataset.dismissModal === "download-announcement") downloadAnnouncementDismissed = true;
    modalRoot.innerHTML = "";
    return;
  }
  if (target.dataset.scroll) {
    const rail = target.closest(".content-row").querySelector(".movie-rail, .top-ten-rail");
    rail.scrollBy({ left: Number(target.dataset.scroll) * rail.clientWidth * .8, behavior: "smooth" });
    return;
  }
  const { action, type, id } = target.dataset;
  if (target.dataset.hero !== undefined) {
    if (heroTimer) window.clearTimeout(heroTimer);
    heroTimer = 0;
    showHeroSlide(Number(target.dataset.hero));
    return;
  }
  if (action === "retry-network") {
    navigate();
    return;
  }
  if (action === "hero-prev") navigateHero(-1);
  if (action === "hero-next") navigateHero(1);
  if (action === "suggest-movie") suggestMovie();
  if (action === "install-pwa") installPwa(target.dataset.platform);
  if (action === "download-instructions") showDownloadInstructions(target.dataset.platform);
  if (action === "select-player-server") selectPlayerServer(target.dataset.server);
  if (action === "anime-details") {
    window.location.hash = animeDetailHash(target.dataset.id, {
      title: target.dataset.title,
      source: target.dataset.source,
      tmdbId: target.dataset.tmdbId,
      playerType: target.dataset.playerType
    });
  }
  if (action === "watch-anime") await startAnimePlayback(target);
  if (action === "watch-anime-random") {
    const seasonSelect = document.querySelector("#anime-tmdb-season");
    const selectedSeason = seasonSelect?.value || target.dataset.season || "1";
    const episodeCount = Number(seasonSelect?.selectedOptions?.[0]?.dataset.episodeCount || target.dataset.episodeCount || 0);
    if (episodeCount > 0) {
      target.dataset.season = selectedSeason;
      target.dataset.episode = String(Math.floor(Math.random() * episodeCount) + 1);
      await startAnimePlayback(target);
    }
  }
  if (action === "anime-retry") navigate();
  if (action === "anime-surprise") await surpriseMeWithAnime();
  if (action === "anime-fullscreen") await fullscreenAnimePlayer();
  if (action === "toggle-anime-favorite") {
    const added = toggleAnimeFavorite({
      id,
      title: target.dataset.title,
      poster_path: target.dataset.poster,
      year: target.dataset.year,
      format: target.dataset.format,
      vote_average: Number(target.dataset.rating || 0)
    });
    target.textContent = added ? "Remove favorite" : "Add favorite";
  }
  if (action === "share-anime") {
    const sharePath = target.dataset.watch === "true"
      ? window.location.hash
      : animeDetailHash(id, {
        title: target.dataset.title,
        source: target.dataset.source,
        tmdbId: target.dataset.tmdbId,
        playerType: target.dataset.playerType
      });
    await shareAnimeUrl(sharePath, target.dataset.title || "Anime on PRYPLAY");
  }
  if (action === "share-anime-category") {
    await shareAnimeUrl(`#/anime/category/${encodeURIComponent(target.dataset.category)}`, `${target.dataset.title || "Anime"} category on PRYPLAY`);
  }
  if (action === "anime-share-watchlist") {
    const ids = readAnimeWatchlist().map((entry) => Number(entry.id)).filter((value) => Number.isInteger(value) && value > 0).slice(0, 30);
    if (!ids.length) showToast("Add anime to your watchlist before sharing it.");
    else await shareAnimeUrl(`#/anime/shared-list?ids=${ids.join(",")}`, "Anime watchlist on PRYPLAY");
  }
  if (action === "remove-anime-watchlist") await removeAnimeListEntry(id);
  if (action === "anime-disconnect") {
    try {
      const response = await fetch("/api/anilist/logout", { method: "POST", credentials: "same-origin" });
      await parseAniListResponse(response);
      animeAccount = null;
      showToast("AniList disconnected.");
      await renderAnimeLibrary();
    } catch (error) {
      showToast(error.message || "AniList could not be disconnected.");
    }
  }
  if (action === "watch-anime-history") {
    const historyEntry = readAnimePlaybackHistory().find((item) => String(item.id) === String(target.dataset.id));
    if (historyEntry) await startAnimePlayback(target, historyEntry);
  }
  if (action === "details") window.location.hash = `#/${type}/${id}`;
  if (action === "image-preview") openImagePreview(target.dataset.imagePath, target.dataset.caption);
  if (action === "play") watchItem(type, id, target.dataset.season, target.dataset.episode, {
    title: target.dataset.title,
    poster: target.dataset.poster,
    year: target.dataset.year,
    rating: target.dataset.rating
  });
  if (action === "back") history.length > 1 ? history.back() : window.location.assign("#/");
  if (action === "trailer") openTrailer(target.dataset.key);
  if (action === "retry") navigate();
  if (action === "watch-episode") {
    const season = target.dataset.season || document.querySelector("#season-select")?.value || "1";
    const episode = target.dataset.episode || document.querySelector("#episode-select")?.value || "1";
    watchItem("tv", id, season, episode, {
      title: target.dataset.title,
      poster: target.dataset.poster,
      year: target.dataset.year,
      rating: target.dataset.rating
    });
  }
  if (action === "play-episode-card") {
    watchItem("tv", id, target.dataset.season, target.dataset.episode, {
      title: target.dataset.title,
      poster: target.dataset.poster,
      year: target.dataset.year,
      rating: target.dataset.rating
    });
  }
  if (action === "toggle-favorite") {
    const item = {
      id,
      type,
      title: target.dataset.title,
      poster_path: target.dataset.poster,
      release_date: target.dataset.year,
      vote_average: Number(target.dataset.rating || 0)
    };
    toggleFavorite(item);
    const favorited = isFavorited(type, id);
    target.textContent = favorited ? "Remove Favorite" : "Add to Favorites";
  }
  if (action === "toggle-watchlist") {
    const item = {
      id,
      type,
      title: target.dataset.title,
      poster_path: target.dataset.poster,
      release_date: target.dataset.year,
      vote_average: Number(target.dataset.rating || 0)
    };
    toggleWatchlist(item);
    const watchlisted = isWatchlisted(type, id);
    target.textContent = watchlisted ? "Remove from Watch Later" : "Watch Later";
  }
  if (action === "remove-favorite") {
    const favorites = readFavorites().filter((item) => !(item.type === type && String(item.id) === String(id)));
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    showToast("Removed from Favorites.");
    navigate();
  }
  if (action === "remove-watchlist") {
    const watchlist = readWatchlist().filter((item) => !(item.type === type && String(item.id) === String(id)));
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify(watchlist));
    showToast("Removed from Watch Later.");
    navigate();
  }
  if (action === "toggle-home-pin") updatePinnedSection("toggle", target.dataset.section);
  if (action === "move-home-section") updatePinnedSection("move", target.dataset.section, Number(target.dataset.direction));
  if (action === "load-more") renderCollection(target.dataset.type, Number(target.dataset.page));
  if (action === "search-more") renderSearch(target.dataset.query, Number(target.dataset.page));
  if (action === "genre-more") renderGenre(target.dataset.id, target.dataset.name, Number(target.dataset.page), target.dataset.tvid || "", target.dataset.media || "all", target.dataset.sort || "popularity.desc");
  if (action === "language-more") renderLanguage(target.dataset.id, target.dataset.name, Number(target.dataset.page));
});

document.addEventListener("submit", (event) => {
  if (event.target.id === "anime-filter-form") {
    event.preventDefault();
    const formData = new FormData(event.target);
    const params = new URLSearchParams();
    for (const key of ["q", "genre", "year", "studio", "rating", "status"]) {
      const value = String(formData.get(key) || "").trim();
      if (value) params.set(key, value);
    }
    window.location.hash = `#/anime/search?${params.toString()}`;
    return;
  }
  if (event.target.id === "search-form") {
    event.preventDefault();
    const query = searchInput.value.trim();
    if (query) {
      if (activeSearchSuggestion >= 0) {
        selectSearchSuggestion(activeSearchSuggestion);
        return;
      }
      closeSearchSuggestions();
      closeSearch();
      window.location.hash = animeMode
        ? `#/anime/search?q=${encodeURIComponent(query)}`
        : `#/search?q=${encodeURIComponent(query)}`;
    }
  }
  if (event.target.id === "api-key-form") {
    event.preventDefault();
    const input = document.querySelector("#api-key-input");
    const value = input.value.trim();
    if (!value) return;
    apiKey = value;
    localStorage.setItem(STORAGE_KEY, apiKey);
    modalRoot.innerHTML = "";
    showToast("TMDB connected. Loading your picks...");
    const alreadyHome = window.location.hash === "#/" || window.location.hash === "";
    window.location.hash = "#/";
    if (alreadyHome) renderHome();
  }
});

document.addEventListener("change", (event) => {
  if (event.target.id === "anime-list-status") void updateAnimeListEntry(event.target);
  if (event.target.id === "anime-list-score") void updateAnimePersonalScore(event.target);
  if (event.target.id === "anime-library-status") {
    const status = event.target.value;
    window.location.hash = status ? `#/anime/library?status=${encodeURIComponent(status)}` : "#/anime/library";
  }
  if (event.target.id === "anime-reviews-sort" || event.target.id === "anime-reviews-min") {
    const section = event.target.closest(".movie-extra-section");
    const heading = section?.querySelector(".movie-extra-heading")?.outerHTML || "";
    if (section) section.innerHTML = `${heading}${animeReviewsMarkup(
      animeReviews,
      section.querySelector("#anime-reviews-sort")?.value || "rating-desc",
      Number(section.querySelector("#anime-reviews-min")?.value || 0)
    )}`;
  }
  if (event.target.id === "season-select") {
    const seasonDetailsLink = document.querySelector("#season-details-link");
    if (seasonDetailsLink) seasonDetailsLink.href = `#/tv/${document.querySelector("#episode-select")?.dataset.showId}/season/${event.target.value}`;
    loadEpisodes(document.querySelector("#episode-select").dataset.showId, Number(event.target.value));
  }
  if (event.target.id === "anime-tmdb-season") {
    const episodeCount = Number(event.target.selectedOptions[0]?.dataset.episodeCount || 1);
    const episodeSelect = document.querySelector("#anime-tmdb-episode");
    if (episodeSelect) {
      episodeSelect.innerHTML = Array.from({ length: Math.max(1, episodeCount) }, (_, index) => `<option value="${index + 1}">Episode ${index + 1}</option>`).join("");
    }
    document.querySelectorAll('[data-action="watch-anime"], [data-action="watch-anime-random"]').forEach((button) => {
      button.dataset.season = event.target.value;
      if (button.dataset.action === "watch-anime-random") button.dataset.episodeCount = String(episodeCount);
      delete button.dataset.episode;
    });
  }
  if (event.target.id === "anime-season-select") window.location.hash = `#/anime/${event.target.value}`;
  if (event.target.id === "anime-watch-season") {
    loadAnimeWatchEpisodes(event.target.dataset.tmdbId, event.target.value, "1");
  }
  if (event.target.id === "anime-watch-episode") {
    const player = document.querySelector("#watch-player");
    if (player?.dataset.animeId) recordAnimeEpisodeStart(player.dataset.animeId, event.target.dataset.season, event.target.value);
    updateAnimePlayerEpisode(event.target.dataset.tmdbId, event.target.dataset.season, event.target.value);
  }
  if (event.target.id === "watch-season-select") {
    loadWatchEpisodes(event.target.dataset.showId, Number(event.target.value));
  }
  if (event.target.id === "watch-episode-select") {
    selectWatchEpisode(event.target.dataset.showId, Number(event.target.dataset.seasonNumber), Number(event.target.value));
  }
  if (event.target.matches("[data-genre-filter]")) {
    const [rawPath, rawQuery = ""] = window.location.hash.slice(1).split("?");
    const query = new URLSearchParams(rawQuery);
    if (event.target.dataset.genreFilter === "media") query.set("media", event.target.value);
    if (event.target.dataset.genreFilter === "sort") query.set("sort", event.target.value);
    window.location.hash = `${rawPath}?${query}`;
  }
});

const languageNav = document.querySelector("#language-nav");
const languageTrigger = document.querySelector("#language-trigger");

function closeSearch() {
  if (document.activeElement === searchInput) searchInput.blur();
  searchForm.classList.remove("search-open");
  searchToggle.setAttribute("aria-expanded", "false");
}

searchToggle.addEventListener("click", () => {
  if (searchForm.classList.contains("search-open") && document.activeElement === searchInput) {
    closeSearch();
    return;
  }
  searchForm.classList.add("search-open");
  searchToggle.setAttribute("aria-expanded", "true");
  searchInput.focus();
});

searchInput.addEventListener("input", handleSearchInput);

searchInput.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown" && !searchSuggestions.hidden) {
    event.preventDefault();
    setActiveSearchSuggestion(activeSearchSuggestion + 1);
  } else if (event.key === "ArrowUp" && !searchSuggestions.hidden) {
    event.preventDefault();
    setActiveSearchSuggestion(activeSearchSuggestion <= 0 ? searchSuggestionItems.length - 1 : activeSearchSuggestion - 1);
  } else if (event.key === "Escape" && !searchSuggestions.hidden) {
    closeSearchSuggestions();
  }
});

searchShell.addEventListener("focusout", (event) => {
  if (!searchShell.contains(event.relatedTarget) && !searchShell.matches(":hover")) closeSearch();
});

searchShell.addEventListener("pointerleave", () => {
  if (!searchShell.contains(document.activeElement)) {
    closeSearchSuggestions();
    closeSearch();
  }
});

languageTrigger.addEventListener("click", () => {
  const isOpen = languageNav.classList.toggle("language-open");
  languageTrigger.setAttribute("aria-expanded", String(isOpen));
});

document.addEventListener("click", (event) => {
  if (!languageNav.contains(event.target)) {
    languageNav.classList.remove("language-open");
    languageTrigger.setAttribute("aria-expanded", "false");
  }
});

const profileNav = document.querySelector("#profile-nav");
const profileButton = document.querySelector("#profile-button");
const profileMenu = document.querySelector("#profile-menu");

function closeProfileMenu() {
  if (!profileNav || !profileButton) return;
  profileNav.classList.remove("profile-open");
  profileButton.setAttribute("aria-expanded", "false");
}

profileButton?.addEventListener("click", (event) => {
  event.stopPropagation();
  const isOpen = profileNav.classList.toggle("profile-open");
  profileButton.setAttribute("aria-expanded", String(isOpen));
  if (isOpen) profileMenu?.querySelector("a")?.focus();
});

document.addEventListener("click", (event) => {
  if (!profileNav?.contains(event.target)) closeProfileMenu();
});

document.querySelectorAll("[data-profile-link]").forEach((link) => {
  link.addEventListener("click", () => closeProfileMenu());
});

document.querySelector("#mobile-menu-toggle").addEventListener("click", (event) => {
  const nav = document.querySelector("#main-nav");
  const open = nav.classList.toggle("nav-open");
  event.currentTarget.setAttribute("aria-expanded", String(open));
});
document.addEventListener("keydown", (event) => {
  const hashPath = window.location.hash.slice(1).split("?")[0];
  const activeElement = event.target instanceof Element ? event.target : null;
  const isEditing = activeElement?.isContentEditable
    || activeElement?.matches("input, textarea, select, button, a, [role='button'], [role='link']");
  if (animeMode && hashPath.startsWith("/anime/watch/") && !isEditing && event.key.toLocaleLowerCase() === "f") {
    event.preventDefault();
    void fullscreenAnimePlayer();
  }
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchForm.classList.add("search-open");
    searchToggle.setAttribute("aria-expanded", "true");
    searchInput.focus();
  }
  if (event.key === "Escape") {
    if (modalRoot.querySelector(".download-announcement-modal")) downloadAnnouncementDismissed = true;
    modalRoot.innerHTML = "";
    languageNav.classList.remove("language-open");
    languageTrigger.setAttribute("aria-expanded", "false");
    closeSearch();
  }
});
applyWebsitePreferences();
syncThemeToggle();
syncAnimeModeToggle();
themeToggle.addEventListener("click", toggleTheme);
animeModeToggle.addEventListener("click", toggleAnimeMode);
window.addEventListener("hashchange", navigate);
window.addEventListener("offline", () => {
  const path = window.location.hash.slice(1).split("?")[0] || "/";
  if (!isKnownRoute(path)) return;
  if (path.startsWith("/anime")) navigate();
  else renderNetworkError();
});
window.addEventListener("online", () => {
  if (page.querySelector(".network-error")) navigate();
});
void completeAniListOAuthCallback();
navigate();
initializePwa();

function initializePwa() {
  if ("serviceWorker" in navigator && window.isSecureContext) {
    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.error("PRYPLAY service worker registration failed.", error);
    });
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    const platform = navigator.userAgentData?.platform || navigator.platform || "";
    if (!/^win/i.test(platform) && !/Windows/i.test(navigator.userAgent)) deferredInstallPrompt = event;
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    setDownloadStatus("PRYPLAY was installed successfully.");
  });
}
