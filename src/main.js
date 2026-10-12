const API_ROOT = "https://api.themoviedb.org/3";
const IMAGE_ROOT = "https://image.tmdb.org/t/p/";
const STORAGE_KEY = "pryplay.tmdb-api-key";
const ENV_API_KEY = import.meta.env.VITE_TMDB_API_KEY?.trim() || "";
const page = document.querySelector("#page-content");
const modalRoot = document.querySelector("#modal-root");
const toastRoot = document.querySelector("#toast-root");
const searchInput = document.querySelector("#search-input");
const searchForm = document.querySelector("#search-form");
const searchToggle = document.querySelector("#search-toggle");
const searchShell = document.querySelector("#search-shell");
const searchSuggestions = document.querySelector("#search-suggestions");
const header = document.querySelector("#site-header");
let apiKey = ENV_API_KEY || localStorage.getItem(STORAGE_KEY) || "";
let heroItems = [];
let heroIndex = 0;
let heroTimer = 0;
let heroPaused = false;
let heroTransitionToken = 0;
let episodeRequestToken = 0;
let searchDebounceTimer = 0;
let searchRequestController = null;
let searchSuggestionItems = [];
let activeSearchSuggestion = -1;
let toastTimer;
let carouselFrame = 0;
let previousCarouselFrame = 0;
let activeCarouselRail = null;
const carouselStates = new WeakMap();

const icon = (name) => {
  const paths = {
    play: '<path d="m8 5 11 7-11 7z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
    close: '<path d="m18 6-12 12M6 6l12 12"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    back: '<path d="m15 18-6-6 6-6"/>'
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || ""}</svg>`;
};

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function imageUrl(path, size = "w500") {
  return path ? `${IMAGE_ROOT}${size}${path}` : "";
}

function titleOf(item) {
  return item.title || item.name || "Untitled";
}

function yearOf(item) {
  const date = item.release_date || item.first_air_date;
  return date ? date.slice(0, 4) : "";
}

function typeOf(item, fallback = "movie") {
  return item.media_type === "tv" || item.first_air_date || fallback === "tv" ? "tv" : "movie";
}

async function api(path, params = {}, options = {}) {
  if (!apiKey) throw new Error("Add your TMDB API key in settings to load titles.");
  const url = new URL(`${API_ROOT}${path}`);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("language", "en-US");
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, value);
  }
  const response = await fetch(url, options);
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

function setLoading(label = "Finding something good...") {
  page.innerHTML = `<div class="state-screen"><span class="loader"></span><p>${escapeHtml(label)}</p></div>`;
}

function setError(error) {
  page.innerHTML = `<section class="state-screen error-state"><span class="state-icon">!</span><h1>We hit a little snag</h1><p>${escapeHtml(error.message || "Please try again in a moment.")}</p><button class="button button-primary" data-action="retry">Try again</button></section>`;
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

function cardMarkup(item, mediaType) {
  mediaType = item.media_type || mediaType;
  const title = titleOf(item);
  const rating = Number(item.vote_average || 0).toFixed(1);
  const poster = imageUrl(item.poster_path, "w500");
  return `<article class="movie-card" data-card="${mediaType}:${item.id}" tabindex="0" aria-label="View ${escapeHtml(title)}">
    <button class="card-poster" data-action="details" data-type="${mediaType}" data-id="${item.id}" aria-label="View details for ${escapeHtml(title)}">
      ${poster ? `<img src="${poster}" alt="" loading="lazy">` : '<span class="poster-placeholder">PRY<span>PLAY</span></span>'}
      <span class="poster-shade"></span>
      <span class="card-play">${icon("play")}</span>
      <span class="rating-badge">${icon("star")} ${rating}</span>
    </button>
    <div class="card-meta"><div><h3>${escapeHtml(title)}</h3><p>${escapeHtml(yearOf(item))}${item.media_type ? ` <span class="dot">·</span> ${mediaType === "tv" ? "Series" : "Movie"}` : ""}</p></div>
      <button class="card-more" data-action="details" data-type="${mediaType}" data-id="${item.id}" aria-label="More about ${escapeHtml(title)}">${icon("info")}</button>
    </div>
  </article>`;
}

function rowMarkup(title, items, type, link = "") {
  if (!items?.length) return "";
  const cards = items.slice(0, 12).map((item) => cardMarkup(item, type)).join("");
  return `<section class="content-row">
    <div class="section-heading"><div><span class="eyebrow">CURATED FOR YOU</span><h2>${escapeHtml(title)}</h2></div>
      <div class="row-controls">${link ? `<a class="text-link" href="${link}">See all <span>↗</span></a>` : ""}
      <button class="row-arrow" data-scroll="-1" aria-label="Scroll ${escapeHtml(title)} left">${icon("back")}</button><button class="row-arrow" data-scroll="1" aria-label="Scroll ${escapeHtml(title)} right">${icon("chevron")}</button></div>
    </div><div class="movie-rail" data-autoplay-rail tabindex="0" aria-label="${escapeHtml(title)}">${cards}</div>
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
        <img src="${imageUrl(item.poster_path, "w500")}" alt="${escapeHtml(titleOf(item))} poster" loading="lazy">
        ${isRecentlyAdded ? '<span class="recently-added-badge">Recently Added</span>' : ""}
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
    <div class="top-ten-rail" data-autoplay-rail tabindex="0" aria-label="${escapeHtml(title)}">${cards}</div>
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
    renderSearchSuggestionState(`No movies or TV shows found for “${escapeHtml(query)}”. Try another title.`, "is-empty");
    return;
  }
  searchSuggestions.innerHTML = items.map((item, index) => {
    const type = item.media_type;
    const title = titleOf(item);
    const poster = imageUrl(item.poster_path, "w92");
    const label = type === "tv" ? "TV Show" : "Movie";
    return `<button class="search-suggestion" id="search-suggestion-${index}" type="button" role="option" aria-selected="false" data-search-index="${index}" data-type="${type}" data-id="${item.id}">
      <span class="search-suggestion-poster">${poster ? `<img src="${poster}" alt="" loading="lazy">` : '<span class="search-poster-fallback">P</span>'}</span>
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
  renderSearchSuggestionState('<span class="suggestion-spinner"></span><span>Searching movies and shows...</span>', "is-loading");
  try {
    const data = await api("/search/multi", { query, page: 1, include_adult: false }, { signal: controller.signal });
    if (controller.signal.aborted || query !== searchInput.value.trim()) return;
    const items = (data.results || []).filter((item) => (item.media_type === "movie" || item.media_type === "tv") && item.id);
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
  if (query.length < 3) return;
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
  window.location.hash = `#/${item.media_type}/${item.id}`;
}

function stopCarouselAutoplay() {
  if (carouselFrame) cancelAnimationFrame(carouselFrame);
  carouselFrame = 0;
  previousCarouselFrame = 0;
  activeCarouselRail = null;
}

function initializeCarousels() {
  stopCarouselAutoplay();
  const rails = [...page.querySelectorAll("[data-autoplay-rail]")];
  for (const rail of rails) {
    const originals = [...rail.children].filter((card) => !card.classList.contains("carousel-copy"));
    if (!originals.length) continue;

    const first = originals[0];
    const gap = parseFloat(getComputedStyle(rail).columnGap) || 0;
    const originalWidth = originals.reduce((width, card) => width + card.getBoundingClientRect().width, 0) + gap * originals.length;
    const canLoopSeamlessly = originalWidth > rail.clientWidth + first.getBoundingClientRect().width;

    if (canLoopSeamlessly) {
      const fragment = document.createDocumentFragment();
      originals.forEach((card) => {
        const copy = card.cloneNode(true);
        copy.classList.add("carousel-copy");
        copy.setAttribute("aria-hidden", "true");
        copy.inert = true;
        fragment.append(copy);
      });
      rail.append(fragment);
    }

    const state = {
      loopWidth: originalWidth,
      looping: canLoopSeamlessly,
      direction: 1,
      resumeAt: 0
    };
    carouselStates.set(rail, state);

    rail.addEventListener("scroll", () => {
      if (!state.looping) return;
      if (rail.scrollLeft >= state.loopWidth) rail.scrollLeft -= state.loopWidth;
      else if (rail.scrollLeft < 0) rail.scrollLeft += state.loopWidth;
    }, { passive: true });
    rail.addEventListener("wheel", () => { state.resumeAt = performance.now() + 1600; }, { passive: true });
    rail.addEventListener("pointerdown", () => {
      activeCarouselRail = rail;
      state.resumeAt = performance.now() + 1600;
    }, { passive: true });
    rail.addEventListener("touchstart", () => { state.resumeAt = performance.now() + 1600; }, { passive: true });
    rail.addEventListener("touchend", () => { state.resumeAt = performance.now() + 1100; }, { passive: true });
    rail.addEventListener("focusin", () => { state.resumeAt = performance.now() + 1000; });
    rail.addEventListener("focusout", () => { state.resumeAt = performance.now() + 650; });
  }

  if (rails.length) carouselFrame = requestAnimationFrame(advanceCarousels);
}

function advanceCarousels(timestamp) {
  if (!previousCarouselFrame) previousCarouselFrame = timestamp;
  const elapsed = Math.min(timestamp - previousCarouselFrame, 40);
  previousCarouselFrame = timestamp;

  page.querySelectorAll("[data-autoplay-rail]").forEach((rail) => {
    const state = carouselStates.get(rail);
    if (!state || rail.matches(":hover") || rail.matches(":focus-within") || timestamp < state.resumeAt) return;

    const maxScroll = rail.scrollWidth - rail.clientWidth;
    if (maxScroll <= 0) return;
    const speed = 30;
    const nextPosition = rail.scrollLeft + state.direction * speed * elapsed / 1000;

    if (state.looping) {
      rail.scrollLeft = nextPosition >= state.loopWidth ? nextPosition - state.loopWidth : nextPosition;
    } else if (nextPosition >= maxScroll) {
      rail.scrollLeft = maxScroll;
      state.direction = -1;
    } else if (nextPosition <= 0) {
      rail.scrollLeft = 0;
      state.direction = 1;
    } else {
      rail.scrollLeft = nextPosition;
    }

  });
  carouselFrame = requestAnimationFrame(advanceCarousels);
}

document.addEventListener("pointerup", () => {
  const state = activeCarouselRail && carouselStates.get(activeCarouselRail);
  if (state) state.resumeAt = performance.now() + 1100;
  activeCarouselRail = null;
});

document.addEventListener("pointercancel", () => {
  const state = activeCarouselRail && carouselStates.get(activeCarouselRail);
  if (state) state.resumeAt = performance.now() + 1100;
  activeCarouselRail = null;
});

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
    const image = images[index] ? imageUrl(images[index], "w780") : "";
    const params = new URLSearchParams({ name: genre.name });
    if (genre.tvId) params.set("tv", genre.tvId);
    return `<a class="genre-tile genre-${index % 6}" href="#/genre/${genre.movieId || 0}?${params}" style="${image ? `--genre-image:url('${image}')` : ""}" aria-label="Explore ${escapeHtml(genre.name)} movies and shows">
      <span class="genre-tile-copy"><span class="genre-tile-kicker">DISCOVER</span><span class="genre-tile-name">${escapeHtml(genre.name)}</span></span><span class="genre-arrow" aria-hidden="true">↗</span>
    </a>`;
  }).join("");
  return `<div class="genre-grid genres-page-grid">${cards}</div>`;
}

function configPanel() {
  return `<section class="connect-panel suggestion-panel"><div class="connect-orb">✦</div><span class="eyebrow">CAN'T PICK A MOVIE?</span><h1>Let us<br><span>surprise you.</span></h1><p>Get a hand-picked movie suggestion based on what's popular right now.</p><button class="button button-primary" data-action="suggest-movie">Suggest a movie <span>→</span></button><small>Connect your TMDB API key in settings to get live movie suggestions.</small><div class="suggestion-result" id="suggestion-result" aria-live="polite"></div></section>`;
}

function suggestionStrip() {
  return `<section class="suggestion-strip" id="suggestion-strip"><div><span class="eyebrow">NEED A LITTLE INSPIRATION?</span><h2>Your next movie night, sorted.</h2></div><button class="button button-primary" data-action="suggest-movie">Suggest a movie <span>→</span></button><div class="suggestion-result" id="suggestion-result" aria-live="polite"></div></section>`;
}

async function renderHome() {
  closeSearchSuggestions();
  stopHeroAutoplay();
  stopCarouselAutoplay();
  setActiveNav("home");
  if (!apiKey) {
    page.innerHTML = `${configPanel()}<section class="content-row preview-row"><div class="section-heading"><div><span class="eyebrow">BUILT FOR MOVIE NIGHTS</span><h2>Meet PRYPLAY</h2></div></div><p class="muted-copy">A cinematic home for trending releases, fan-favorite shows and the stories you haven't discovered yet.</p></section>`;
    return;
  }
  page.innerHTML = `<div class="hero-skeleton"></div>${suggestionStrip()}<section class="content-row"><div class="section-heading"><div><span class="eyebrow">RIGHT NOW</span><h2>Trending this week</h2></div></div><div class="movie-rail">${skeletonCards()}</div></section>`;
  try {
    const [trending, popularTv, popularMovies, topRated, indiaMovies, worldMovies, indiaShows, worldShows] = await Promise.all([
      api("/trending/all/week"),
      api("/tv/popular"),
      api("/movie/popular"),
      api("/movie/top_rated"),
      api("/discover/movie", { region: "IN", sort_by: "popularity.desc", page: 1 }),
      api("/trending/movie/week"),
      api("/discover/tv", { with_origin_country: "IN", sort_by: "popularity.desc", page: 1 }),
      api("/trending/tv/week")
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
    const mediaSamples = [
      ...(trending.results || []),
      ...(popularTv.results || []).map((item) => ({ ...item, media_type: "tv" })),
      ...(popularMovies.results || []).map((item) => ({ ...item, media_type: "movie" })),
      ...(topRated.results || []).map((item) => ({ ...item, media_type: "movie" })),
      ...(indiaMovies.results || []).map((item) => ({ ...item, media_type: "movie" })),
      ...(worldMovies.results || []).map((item) => ({ ...item, media_type: "movie" })),
      ...(indiaShows.results || []).map((item) => ({ ...item, media_type: "tv" })),
      ...(worldShows.results || []).map((item) => ({ ...item, media_type: "tv" }))
    ];
    page.innerHTML = `${hero ? heroMarkup(hero) : ""}${suggestionStrip()}${rowMarkup("Trending this week", trending.results, "movie", "#/movies")}${topTenMarkup("Top 10 Movies in India", indiaMovies.results, "movie", "#/movies")}${topTenMarkup("Top 10 Movies in the World", worldMovies.results, "movie", "#/movies")}${rowMarkup("Popular series", popularTv.results, "tv", "#/tv")}${topTenMarkup("Top 10 Shows in India", indiaShows.results, "tv", "#/tv")}${topTenMarkup("Top 10 Shows in the World", worldShows.results, "tv", "#/tv")}${rowMarkup("Top rated movies", topRated.results, "movie", "#/movies")}${rowMarkup("Popular movies", popularMovies.results, "movie", "#/movies")}`;
    bindHero();
    scheduleHeroAutoplay();
    initializeCarousels();
  } catch (error) {
    setError(error);
  }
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
    result.innerHTML = `<article class="suggestion-card"><img src="${imageUrl(movie.poster_path, "w342")}" alt="" loading="lazy"><div class="suggestion-copy"><span class="eyebrow">TONIGHT'S PICK</span><h3>${escapeHtml(titleOf(movie))}</h3><p>${escapeHtml(yearOf(movie))} <span>·</span> <span class="rating">${icon("star")} ${Number(movie.vote_average || 0).toFixed(1)}</span></p><p class="suggestion-overview">${escapeHtml(movie.overview || "A popular pick from TMDB.")}</p><div class="suggestion-actions"><button class="button button-primary" data-action="play" data-type="movie" data-id="${movie.id}">${icon("play")} Watch now</button><button class="button button-glass" data-action="details" data-type="movie" data-id="${movie.id}">More info</button></div></div><button class="suggestion-again" data-action="suggest-movie" aria-label="Suggest another movie">↻</button></article>`;
  } catch (error) {
    result.innerHTML = `<p class="suggestion-error">${escapeHtml(error.message || "Couldn't find a suggestion. Please try again.")}</p>`;
  }
}

function heroMarkup(item) {
  heroIndex = Math.max(0, heroItems.indexOf(item));
  return `<section class="hero" aria-roledescription="carousel" aria-label="Featured titles">
    <img class="hero-backdrop is-active" src="${imageUrl(item.backdrop_path, "original")}" alt="" fetchpriority="high">
    <img class="hero-backdrop" alt="" aria-hidden="true">
    <div class="hero-vignette"></div>
    ${heroContentMarkup(item)}
    ${heroControlsMarkup()}
  </section>`;
}

function heroContentMarkup(item) {
  const kind = typeOf(item);
  const title = titleOf(item);
  return `<div class="hero-content" aria-live="polite" aria-atomic="true">
    <span class="hero-kicker"><span class="live-dot"></span> THIS WEEK'S PICK <span class="kicker-divider">/</span> ${kind === "tv" ? "SERIES" : "FILM"}</span>
    <h1>${escapeHtml(title)}</h1><div class="hero-facts"><span class="rating">${icon("star")} ${Number(item.vote_average || 0).toFixed(1)}</span><span>${escapeHtml(yearOf(item))}</span><span class="fact-pill">${kind === "tv" ? "Series" : "Movie"}</span></div>
    <p>${escapeHtml(item.overview || "A story worth settling in for.")}</p>
    <div class="hero-actions"><button class="button button-primary" data-action="play" data-type="${kind}" data-id="${item.id}">${icon("play")} Watch now</button><button class="button button-glass" data-action="details" data-type="${kind}" data-id="${item.id}">${icon("info")} More info</button></div>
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
  if (heroPaused || heroTimer || heroItems.length < 2 || !hero || document.hidden || hero.matches(":hover, :focus-within")) return;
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
  const nextImageUrl = imageUrl(item.backdrop_path, "original");
  const nextImage = new Image();
  nextImage.onload = () => {
    if (token !== heroTransitionToken || !hero.isConnected) return;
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

async function renderDetails(type, id) {
  setActiveNav("");
  setLoading("Gathering the details...");
  try {
    const [item, videos, credits] = await Promise.all([
      api(`/${type}/${id}`), api(`/${type}/${id}/videos`), api(`/${type}/${id}/credits`)
    ]);
    const trailer = (videos.results || []).find((video) => video.site === "YouTube" && (video.type === "Trailer" || video.type === "Teaser"));
    const backdrop = imageUrl(item.backdrop_path, "original");
    const genres = (item.genres || []).map((genre) => `<span class="genre-chip">${escapeHtml(genre.name)}</span>`).join("");
    const cast = (credits.cast || []).slice(0, 5).map((person) => person.name).join(" · ");
    let seasons = "";
    if (type === "tv") {
      seasons = `<div class="episode-browser"><div class="season-picker"><label for="season-select">Season</label><select id="season-select">${(item.seasons || []).filter((season) => season.season_number > 0).map((season) => `<option value="${season.season_number}">${escapeHtml(season.name)}</option>`).join("")}</select><label for="episode-select">Episode</label><select id="episode-select" data-show-id="${item.id}"><option>Loading episodes...</option></select><button class="button button-primary episode-play" data-action="watch-episode" data-type="tv" data-id="${item.id}">${icon("play")} Play episode</button></div><div class="episode-list-heading"><div><span class="eyebrow">SEASON EPISODES</span><h2>Episodes</h2></div><span class="episode-count" id="episode-count"></span></div><div class="episode-list" id="episode-list" aria-live="polite"><div class="episode-list-loading"><span class="loader"></span><span>Loading episodes...</span></div></div></div>`;
    }
    page.innerHTML = `<section class="detail-page"><div class="detail-backdrop" style="--detail-image:url('${backdrop}')"></div><div class="detail-content"><button class="back-link" data-action="back">${icon("back")} Back to browsing</button><div class="detail-layout"><div class="detail-poster">${item.poster_path ? `<img src="${imageUrl(item.poster_path, "w500")}" alt="${escapeHtml(titleOf(item))} poster">` : '<div class="poster-placeholder">PRY<span>PLAY</span></div>'}</div><div class="detail-copy"><span class="eyebrow">${type === "tv" ? "SERIES" : "FEATURED FILM"} <span class="kicker-divider">/</span> ${escapeHtml(yearOf(item))}</span><h1>${escapeHtml(titleOf(item))}</h1><div class="detail-facts"><span class="rating">${icon("star")} ${Number(item.vote_average || 0).toFixed(1)}</span><span>${type === "tv" ? `${item.number_of_seasons || 0} Seasons` : item.runtime ? `${item.runtime} min` : "Feature film"}</span><span>${escapeHtml(item.original_language?.toUpperCase() || "")}</span></div><div class="genre-list">${genres}</div><h2>Overview</h2><p class="overview">${escapeHtml(item.overview || "No description is available for this title yet.")}</p>${cast ? `<p class="cast-line"><strong>Starring</strong> ${escapeHtml(cast)}</p>` : ""}<div class="detail-actions"><button class="button button-primary" data-action="${type === "tv" ? "watch-episode" : "play"}" data-type="${type}" data-id="${item.id}">${icon("play")} ${type === "tv" ? "Play first episode" : "Watch now"}</button>${trailer ? `<button class="button button-glass" data-action="trailer" data-key="${escapeHtml(trailer.key)}">${icon("play")} Watch trailer</button>` : ""}</div>${seasons}</div></div></div></section>`;
    if (type === "tv") await loadEpisodes(id, Number(document.querySelector("#season-select")?.value || 1));
  } catch (error) { setError(error); }
}

async function loadEpisodes(showId, seasonNumber) {
  const select = document.querySelector("#episode-select");
  const episodeList = document.querySelector("#episode-list");
  const episodeCount = document.querySelector("#episode-count");
  if (!select || !episodeList) return;
  const requestToken = ++episodeRequestToken;
  select.innerHTML = "<option>Loading episodes...</option>";
  episodeList.innerHTML = '<div class="episode-list-loading"><span class="loader"></span><span>Loading episodes...</span></div>';
  if (episodeCount) episodeCount.textContent = "";
  try {
    const season = await api(`/tv/${showId}/season/${seasonNumber}`);
    if (requestToken !== episodeRequestToken || !select.isConnected || Number(document.querySelector("#season-select")?.value) !== Number(seasonNumber)) return;
    const episodes = season.episodes || [];
    select.innerHTML = episodes.map((episode) => `<option value="${episode.episode_number}">E${String(episode.episode_number).padStart(2, "0")} · ${escapeHtml(episode.name)}</option>`).join("") || "<option value='1'>Episode 1</option>";
    if (episodeCount) episodeCount.textContent = `${episodes.length} ${episodes.length === 1 ? "episode" : "episodes"}`;
    episodeList.innerHTML = episodes.length
      ? episodes.map((episode) => episodeCardMarkup(episode, showId, seasonNumber)).join("")
      : '<p class="episode-list-empty">No episodes are available for this season.</p>';
  } catch (error) {
    if (requestToken !== episodeRequestToken || !select.isConnected) return;
    select.innerHTML = "<option value='1'>Episode 1</option>";
    episodeList.innerHTML = `<p class="episode-list-error">${escapeHtml(error.message || "Episodes could not be loaded.")}</p>`;
  }
}

function episodeCardMarkup(episode, showId, seasonNumber) {
  const episodeNumber = Number(episode.episode_number);
  const thumbnail = episode.still_path ? imageUrl(episode.still_path, "w500") : "";
  const runtime = Number(episode.runtime);
  const duration = runtime > 0 ? `${runtime} min` : "Episode";
  const summary = episode.overview?.trim() || "Episode details are not available.";
  const number = String(episodeNumber).padStart(2, "0");
  return `<button class="episode-card" type="button" data-action="play-episode-card" data-type="tv" data-id="${showId}" data-season="${seasonNumber}" data-episode="${episodeNumber}" aria-label="Play episode ${number}: ${escapeHtml(episode.name || `Episode ${episodeNumber}`)}">
    <span class="episode-thumbnail">${thumbnail ? `<img src="${thumbnail}" alt="" loading="lazy">` : '<span class="episode-thumbnail-fallback">PRY<span>PLAY</span></span>'}<span class="episode-play-overlay">${icon("play")}</span><span class="episode-number">E${number}</span></span>
    <span class="episode-card-copy"><span class="episode-card-topline"><span>EPISODE ${number}</span><span class="episode-duration">${escapeHtml(duration)}</span></span><span class="episode-card-title">${escapeHtml(episode.name || `Episode ${episodeNumber}`)}</span><span class="episode-card-description">${escapeHtml(summary)}</span></span>
  </button>`;
}

function renderWatch(type, id, season = "1", episode = "1") {
  setActiveNav("");
  const src = type === "tv"
    ? `https://cinesrc.st/embed/tv/${encodeURIComponent(id)}?s=${encodeURIComponent(season)}&e=${encodeURIComponent(episode)}`
    : `https://cinesrc.st/embed/movie/${encodeURIComponent(id)}`;
  page.innerHTML = `<section class="watch-page"><div class="watch-topbar"><button class="back-link" data-action="back">${icon("back")} Back</button><span class="watch-brand"><span class="brand-mark">P</span> PRYPLAY <span class="watch-divider">/</span> PLAYER</span><a href="https://cinesrc.st/docs" target="_blank" rel="noreferrer" class="player-help">Player help ↗</a></div><div class="player-frame"><iframe src="${src}" title="Video player" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="origin"></iframe></div><div class="player-note"><span>ⓘ</span><p>Video playback is provided by CineSRC. PRYPLAY does not host video content.</p></div></section>`;
}

function openTrailer(key) {
  modalRoot.innerHTML = `<div class="modal-backdrop" data-dismiss-modal><section class="modal trailer-modal" role="dialog" aria-modal="true" aria-label="Movie trailer"><button class="modal-close" data-dismiss-modal aria-label="Close">${icon("close")}</button><div class="trailer-frame"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?autoplay=1" title="Trailer" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div></section></div>`;
}

function openSettings() {
  modalRoot.innerHTML = `<div class="modal-backdrop" data-dismiss-modal><section class="modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title"><button class="modal-close" data-dismiss-modal aria-label="Close">${icon("close")}</button><span class="eyebrow">PERSONALIZE YOUR EXPERIENCE</span><h2 id="settings-title">Connect to TMDB</h2><p>PRYPLAY uses your TMDB API key to bring in live movie and TV data. Get a free key from your <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">TMDB account settings</a>.</p><form id="api-key-form"><label for="api-key-input">TMDB API key (v3 auth)</label><input id="api-key-input" type="password" placeholder="Paste your API key" autocomplete="off" value="${escapeHtml(apiKey)}" required><div class="settings-actions"><button type="button" class="button button-outline" data-dismiss-modal>Cancel</button><button type="submit" class="button button-primary">Save key</button></div></form><small>Your key is stored only in this browser's local storage.</small></section></div>`;
  document.querySelector("#api-key-input")?.focus();
}
window.openSettings = openSettings;

function watchItem(type, id, season, episode) {
  if (type === "tv") {
    const seasonNumber = season || "1";
    const episodeNumber = episode || "1";
    window.location.hash = `#/watch/tv/${id}?season=${seasonNumber}&episode=${episodeNumber}`;
  } else {
    window.location.hash = `#/watch/movie/${id}`;
  }
}

function navigate() {
  stopCarouselAutoplay();
  stopHeroAutoplay();
  document.querySelector("#main-nav").classList.remove("nav-open");
  document.querySelector("#mobile-menu-toggle").setAttribute("aria-expanded", "false");
  languageNav.classList.remove("language-open");
  languageTrigger.setAttribute("aria-expanded", "false");
  const [rawPath, rawQuery = ""] = window.location.hash.slice(1).split("?");
  const path = rawPath || "/";
  const query = new URLSearchParams(rawQuery);
  if (path === "/" || path === "") renderHome();
  else if (path === "/movies") renderCollection("movie");
  else if (path === "/tv") renderCollection("tv");
  else if (path === "/genres") renderGenres();
  else if (path.startsWith("/language/")) renderLanguage(path.split("/")[2], query.get("name") || "Language");
  else if (path === "/search") {
    const term = query.get("q") || "";
    searchInput.value = term;
    renderSearch(term);
  } else if (path.startsWith("/genre/")) renderGenre(path.split("/")[2], query.get("name") || "Genre", 1, query.get("tv") || "", query.get("media") || "all", query.get("sort") || "popularity.desc");
  else if (path.startsWith("/watch/")) {
    const [, , type, id] = path.split("/");
    renderWatch(type, id, query.get("season"), query.get("episode"));
  } else if (path.startsWith("/movie/") || path.startsWith("/tv/")) {
    const [type, id] = path.slice(1).split("/");
    renderDetails(type, id);
  } else renderHome();
}

document.addEventListener("click", async (event) => {
  const target = event.target.closest("[data-action], [data-scroll], [data-dismiss-modal], [data-hero], [data-search-index]");
  if (!target) return;
  if (target.dataset.searchIndex !== undefined) {
    selectSearchSuggestion(Number(target.dataset.searchIndex));
    return;
  }
  if (target.hasAttribute("data-dismiss-modal")) { modalRoot.innerHTML = ""; return; }
  if (target.dataset.scroll) {
    const rail = target.closest(".content-row").querySelector(".movie-rail, .top-ten-rail");
    const state = carouselStates.get(rail);
    if (state) state.resumeAt = performance.now() + 1600;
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
  if (action === "hero-prev") navigateHero(-1);
  if (action === "hero-next") navigateHero(1);
  if (action === "open-settings") openSettings();
  if (action === "suggest-movie") suggestMovie();
  if (action === "details") window.location.hash = `#/${type}/${id}`;
  if (action === "play") watchItem(type, id);
  if (action === "back") history.length > 1 ? history.back() : window.location.assign("#/");
  if (action === "trailer") openTrailer(target.dataset.key);
  if (action === "retry") navigate();
  if (action === "watch-episode") {
    const season = document.querySelector("#season-select")?.value || "1";
    const episode = document.querySelector("#episode-select")?.value || "1";
    watchItem("tv", id, season, episode);
  }
  if (action === "play-episode-card") {
    watchItem("tv", id, target.dataset.season, target.dataset.episode);
  }
  if (action === "load-more") renderCollection(target.dataset.type, Number(target.dataset.page));
  if (action === "search-more") renderSearch(target.dataset.query, Number(target.dataset.page));
  if (action === "genre-more") renderGenre(target.dataset.id, target.dataset.name, Number(target.dataset.page), target.dataset.tvid || "", target.dataset.media || "all", target.dataset.sort || "popularity.desc");
  if (action === "language-more") renderLanguage(target.dataset.id, target.dataset.name, Number(target.dataset.page));
});

document.addEventListener("submit", (event) => {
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
      window.location.hash = `#/search?q=${encodeURIComponent(query)}`;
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
  if (event.target.id === "season-select") {
    loadEpisodes(document.querySelector("#episode-select").dataset.showId, Number(event.target.value));
  }
  if (event.target.matches("[data-genre-filter]")) {
    const [rawPath, rawQuery = ""] = window.location.hash.slice(1).split("?");
    const query = new URLSearchParams(rawQuery);
    if (event.target.dataset.genreFilter === "media") query.set("media", event.target.value);
    if (event.target.dataset.genreFilter === "sort") query.set("sort", event.target.value);
    window.location.hash = `${rawPath}?${query}`;
  }
});

document.querySelector("#settings-button").addEventListener("click", openSettings);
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

document.querySelector("#mobile-menu-toggle").addEventListener("click", (event) => {
  const nav = document.querySelector("#main-nav");
  const open = nav.classList.toggle("nav-open");
  event.currentTarget.setAttribute("aria-expanded", String(open));
});
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchForm.classList.add("search-open");
    searchToggle.setAttribute("aria-expanded", "true");
    searchInput.focus();
  }
  if (event.key === "Escape") {
    modalRoot.innerHTML = "";
    languageNav.classList.remove("language-open");
    languageTrigger.setAttribute("aria-expanded", "false");
    closeSearch();
  }
});
window.addEventListener("hashchange", navigate);
navigate();
