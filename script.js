// ======================================
// AniVerse - Live Anime Database
// Data from the AniList GraphQL API
// Every section loads live, with "Load more" and genre filters.
// ======================================

const API_URL = "https://graphql.anilist.co";
const CACHE_HOURS = 1;
const SEEN_KEY = "aniverseSeenEpisodes";
const ALERT_CHECK_MINUTES = 10;

const $ = (selector, root = document) => root.querySelector(selector);

let activeGenre = "All";
const activeFilters = {
  status: "All",
  format: "All",
  season: "All",
  year: "All",
  score: 0,
  sort: "feed"
};

const GRADIENTS = [
  ["#7f1d1d", "#111827"], ["#312e81", "#111827"], ["#166534", "#111827"],
  ["#be185d", "#1e1b4b"], ["#0ea5e9", "#a855f7"], ["#ea580c", "#111827"]
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// ======================================
// FEEDS (one per section on the homepage)
// ======================================

const FEEDS = {
  trending: { sort: "TRENDING_DESC", status: null, format: null, minPopularity: null, perPage: 12 },
  airing:   { sort: "POPULARITY_DESC", status: "RELEASING", format: "TV", minPopularity: null, perPage: 8, showNext: true },
  upcoming: { sort: "POPULARITY_DESC", status: "NOT_YET_RELEASED", format: "TV", minPopularity: null, perPage: 8 },
  popular:  { sort: "POPULARITY_DESC", status: null, format: null, minPopularity: null, perPage: 12 },
  toprated: { sort: "SCORE_DESC", status: null, format: null, minPopularity: 50000, perPage: 12 }
};

Object.entries(FEEDS).forEach(([name, feed]) => {
  feed.name = name;
  feed.items = [];
  feed.page = 0;
  feed.hasNext = false;
  feed.loading = false;
  feed.loaded = false;
  feed.error = false;
  feed.started = false;
  feed.token = 0;
});

const MEDIA_FIELDS = `
  id
  title { english romaji }
  averageScore
  episodes
  genres
  status
  coverImage { large extraLarge }
  siteUrl
  startDate { year month day }
  nextAiringEpisode { episode airingAt }
`;

function buildQuery(feed) {
  return `
    query (
      $page: Int,
      $genre: String,
      $status: MediaStatus,
      $format: MediaFormat,
      $season: MediaSeason,
      $seasonYear: Int,
      $minScore: Int,
      $sort: [MediaSort]
    ) {
      Page(page: $page, perPage: ${feed.perPage}) {
        pageInfo { hasNextPage }
        media(
          type: ANIME,
          isAdult: false,
          sort: $sort,
          genre: $genre,
          status: $status,
          format: $format,
          season: $season,
          seasonYear: $seasonYear,
          averageScore_greater: $minScore
          ${feed.minPopularity ? ", popularity_greater: " + feed.minPopularity : ""}
        ) {
          ${MEDIA_FIELDS}
        }
      }
    }`;
}


// ======================================
// HELPERS
// ======================================

function formatScore(score) {
  if (typeof score !== "number") return "★ Not rated";

  const rating = score / 10;
  let label;

  if (rating >= 9) {
    label = "Exceptional";
  } else if (rating >= 8) {
    label = "Excellent";
  } else if (rating >= 7) {
    label = "Good";
  } else {
    label = "Mixed";
  }

  return `★ ${rating.toFixed(1)}/10 · ${label}`;
}

// Short version for the small badge on poster cards (the long one overflows)
function formatBadge(score) {
  return typeof score === "number" ? `★ ${(score / 10).toFixed(1)}` : "★ N/A";
}

function formatStartDate(date) {
  if (!date || !date.year) return "Start date TBA";
  if (!date.month) return `Starts ${date.year}`;
  const month = MONTHS[date.month - 1];
  return date.day ? `Starts ${month} ${date.day}, ${date.year}` : `Starts ${month} ${date.year}`;
}

function timeUntil(unixSeconds) {
  const minutes = Math.floor((unixSeconds * 1000 - Date.now()) / 60000);
  if (minutes <= 0) return "moments";

  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  return `${minutes}m`;
}

function normalize(media, feed) {
  const soon = media.status === "NOT_YET_RELEASED";

  return {
    id: media.id,
    title: media.title?.english || media.title?.romaji || "Untitled",
    score: typeof media.averageScore === "number" ? media.averageScore : null,
    episodes: media.episodes ?? null,
    genres: media.genres?.length ? media.genres : ["Anime"],
    img: media.coverImage?.extraLarge || media.coverImage?.large || null,
    url: media.siteUrl || `https://anilist.co/anime/${media.id}`,
    grad: GRADIENTS[media.id % GRADIENTS.length],
    soon,
    ongoing: media.status === "RELEASING",
    startText: soon ? formatStartDate(media.startDate) : null,
    startYear: media.startDate?.year || null,
    next: feed.showNext && media.nextAiringEpisode ? media.nextAiringEpisode : null
  };
}

function readCached(key) {
  try {
    const cached = JSON.parse(localStorage.getItem(key) || "null");
    if (!cached || !cached.data || !Array.isArray(cached.data.media)) return null;
    return (Date.now() - cached.time) / 36e5 < CACHE_HOURS ? cached.data : null;
  } catch {
    return null;
  }
}

function writeCached(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify({ time: Date.now(), data }));
  } catch {
    /* storage full or blocked: ignore */
  }
}

async function fetchJikanFallback(feed, page) {
  let endpoint;

  if (feed.name === "airing") {
    endpoint = "https://api.jikan.moe/v4/seasons/now";
  } else if (feed.name === "upcoming") {
    endpoint = "https://api.jikan.moe/v4/seasons/upcoming";
  } else if (feed.name === "toprated") {
    endpoint = "https://api.jikan.moe/v4/top/anime";
  } else {
    endpoint = "https://api.jikan.moe/v4/top/anime?filter=bypopularity";
  }

  const separator = endpoint.includes("?") ? "&" : "?";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  let response;
  try {
    response = await fetch(`${endpoint}${separator}page=${page}&limit=${feed.perPage}&sfw=true`, {
      headers: { "Accept": "application/json" },
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) throw new Error("Fallback request failed: " + response.status);

  const result = await response.json();
  if (!Array.isArray(result.data)) throw new Error("No fallback anime data received.");

  const media = result.data.map(anime => ({
    id: anime.mal_id,
    title: {
      english: anime.title_english || null,
      romaji: anime.title || null
    },
    averageScore: typeof anime.score === "number" ? Math.round(anime.score * 10) : null,
    episodes: anime.episodes ?? null,
    genres: Array.isArray(anime.genres)
        ? anime.genres.map(genre => genre.name)
        : [],
    status: feed.name === "airing"
      ? "RELEASING"
      : feed.name === "upcoming"
        ? "NOT_YET_RELEASED"
        : anime.status === "Currently Airing"
          ? "RELEASING"
          : "FINISHED",
    coverImage: {
      large: anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url || null,
      extraLarge: anime.images?.jpg?.large_image_url || null
    },
    siteUrl: anime.url || null,
    startDate: {
      year: anime.aired?.prop?.from?.year || anime.year || null,
      month: anime.aired?.prop?.from?.month || null,
      day: anime.aired?.prop?.from?.day || null
    },
    nextAiringEpisode: null
  }));

  return {
    media,
    hasNext: Boolean(result.pagination?.has_next_page)
  };
}

function getFallbackMedia(feed) {
  const catalogue = [
    { id: 21, title: "One Piece", score: 89, episodes: null, genres: ["Action", "Adventure", "Comedy"], status: "RELEASING", year: 1999 },
    { id: 1535, title: "Death Note", score: 85, episodes: 37, genres: ["Mystery", "Psychological", "Supernatural"], status: "FINISHED", year: 2006 },
    { id: 16498, title: "Attack on Titan", score: 85, episodes: 25, genres: ["Action", "Drama", "Fantasy"], status: "FINISHED", year: 2013 },
    { id: 101922, title: "Demon Slayer", score: 84, episodes: null, genres: ["Action", "Fantasy", "Supernatural"], status: "RELEASING", year: 2019 },
    { id: 113415, title: "Jujutsu Kaisen", score: 85, episodes: null, genres: ["Action", "Fantasy", "Supernatural"], status: "RELEASING", year: 2020 },
    { id: 11061, title: "Hunter x Hunter", score: 90, episodes: 148, genres: ["Action", "Adventure", "Fantasy"], status: "FINISHED", year: 2011 },
    { id: 151807, title: "Solo Leveling", score: 82, episodes: null, genres: ["Action", "Fantasy"], status: "RELEASING", year: 2024 },
    { id: 154587, title: "Frieren: Beyond Journey's End", score: 92, episodes: null, genres: ["Adventure", "Drama", "Fantasy"], status: "FINISHED", year: 2023 }
  ];
  const airing = catalogue.filter(item => item.status === "RELEASING");
  const upcoming = [
    { id: 20912, title: "Haikyuu!!: The Dumpster Battle", score: 86, episodes: 1, genres: ["Sports", "Drama"], status: "NOT_YET_RELEASED", year: 2024 },
    { id: 162670, title: "Blue Lock vs. U-20 Japan", score: 79, episodes: null, genres: ["Sports", "Drama"], status: "NOT_YET_RELEASED", year: 2024 },
    { id: 183313, title: "The Apothecary Diaries Season 2", score: 86, episodes: null, genres: ["Drama", "Mystery"], status: "NOT_YET_RELEASED", year: 2025 }
  ];
  let source = feed.name === "airing" ? airing : feed.name === "upcoming" ? upcoming : catalogue;
  if (activeGenre !== "All") {
    source = source.filter(item => item.genres.includes(activeGenre));
  }

  return source.map(item => ({
    id: item.id,
    title: { english: item.title, romaji: item.title },
    averageScore: item.score,
    episodes: item.episodes,
    genres: item.genres,
    status: item.status,
    coverImage: { large: null, extraLarge: null },
    siteUrl: `https://anilist.co/anime/${item.id}`,
    startDate: { year: item.year, month: null, day: null },
    nextAiringEpisode: null
  }));
}

async function fetchFeedPage(feed, page, genre) {
  const status = activeFilters.status === "All"
    ? feed.status
    : activeFilters.status;
  const format = activeFilters.format === "All"
    ? feed.format
    : activeFilters.format;
  const season = activeFilters.season === "All" ? null : activeFilters.season;
  const exactYear = /^\d+$/.test(activeFilters.year) ? Number(activeFilters.year) : null;
  const sort = activeFilters.sort === "feed" ? [feed.sort] : [activeFilters.sort];

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    let response;

    try {
      response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          query: buildQuery(feed),
          variables: {
            page,
            genre: genre === "All" ? null : genre,
            status: status || null,
            format: format || null,
            season,
            seasonYear: exactYear,
            minScore: activeFilters.score > 0 ? activeFilters.score : null,
            sort
          }
        })
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) throw new Error("AniList request failed: " + response.status);

    const result = await response.json();
    const pageData = result.data?.Page;
    if (!pageData || !Array.isArray(pageData.media)) throw new Error("No anime data received.");

    return { media: pageData.media, hasNext: Boolean(pageData.pageInfo?.hasNextPage) };
  } catch (anilistError) {
    console.warn(`AniList ${feed.name} unavailable; trying fallback API:`, anilistError);
    try {
      return await fetchJikanFallback(feed, page);
    } catch (fallbackError) {
      console.warn(`Fallback API ${feed.name} unavailable; using cached catalogue:`, fallbackError);
      return { media: getFallbackMedia(feed), hasNext: false };
    }
  }
}


// ======================================
// LOAD A FEED
// ======================================

async function loadFeed(feed, reset = false) {
  if (feed.loading && !reset) return;

  if (reset) {
    feed.token++;
    feed.items = [];
    feed.page = 0;
    feed.hasNext = false;
    feed.loaded = false;
    feed.error = false;
  }

  const myToken = feed.token;
  const page = feed.page + 1;
  const genre = activeGenre;
  const filterKey = [
    feed.name,
    genre,
    activeFilters.status,
    activeFilters.format,
    activeFilters.season,
    activeFilters.year,
    activeFilters.score,
    activeFilters.sort
  ].join(":");
  const cacheKey = `aniverse-feed-v3:${filterKey}`;
  const cacheable =
    genre === "All" &&
    page === 1 &&
    activeFilters.status === "All" &&
    activeFilters.format === "All" &&
    activeFilters.season === "All" &&
    activeFilters.year === "All" &&
    activeFilters.score === 0 &&
    activeFilters.sort === "feed";

  feed.loading = true;
  feed.error = false;
  renderFeed(feed);

  try {
    let data = cacheable ? readCached(cacheKey) : null;

    if (!data) {
      data = await fetchFeedPage(feed, page, genre);
      if (cacheable) writeCached(cacheKey, data);
    }

    if (myToken !== feed.token) return; // a newer request replaced this one

    const known = new Set(feed.items.map(item => item.id));
    data.media
      .filter(media => activeFilters.year !== "older" ||
        !media.startDate?.year ||
        media.startDate.year <= 2019)
      .forEach(media => {
      if (!known.has(media.id)) feed.items.push(normalize(media, feed));
      });

    feed.page = page;
    feed.hasNext = data.hasNext;
    feed.loaded = true;

  } catch (error) {
    if (myToken !== feed.token) return;
    console.error(`AniVerse ${feed.name} error:`, error);
    feed.error = true;

  } finally {
    if (myToken === feed.token) {
      feed.loading = false;
      renderFeed(feed);
    }
  }
}

function allLoadedItems() {
  const seen = new Set();
  const items = [];

  Object.values(FEEDS).forEach(feed => feed.items.forEach(item => {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      items.push(item);
    }
  }));

  return items;
}


// ======================================
// WATCHLIST BUTTON
// ======================================

function setSaveState(button, saved) {
  button.classList.toggle("saved", saved);
  button.setAttribute("aria-pressed", String(saved));
  button.textContent = saved ? "♥" : "♡";
  button.setAttribute(
    "aria-label",
    (saved ? "Remove from watchlist: " : "Add to watchlist: ") + button.dataset.title
  );
}

function createSaveButton(anime) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "save-btn";
  button.dataset.id = anime.id;
  button.dataset.title = anime.title;
  setSaveState(button, AniVerseWatchlist.has(anime.id));

  button.addEventListener("click", () => {
    setSaveState(button, AniVerseWatchlist.toggle(anime.id));
  });

  return button;
}

window.addEventListener("watchlistchange", () => {
  document.querySelectorAll(".save-btn").forEach(button =>
    setSaveState(button, AniVerseWatchlist.has(button.dataset.id))
  );
});


// ======================================
// POSTERS + CARDS
// ======================================

async function hydratePosterCover(anime, poster) {
  const cacheKey = `aniverse-cover-v1:${anime.id}:${anime.title}`;
  let url = null;

  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (cached?.url) url = cached.url;
  } catch {
    /* ignore bad cache */
  }

  if (!url) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      let response;

      try {
        response = await fetch(
          `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(anime.title)}&limit=1&sfw=true`,
          { headers: { "Accept": "application/json" }, signal: controller.signal }
        );
      } finally {
        clearTimeout(timeout);
      }

      if (response.ok) {
        const result = await response.json();
        url = result.data?.[0]?.images?.jpg?.large_image_url ||
          result.data?.[0]?.images?.jpg?.image_url || null;
      }
    } catch {
      /* keep the fallback poster */
    }
  }

  if (!url?.startsWith("https://")) return;

  try {
    localStorage.setItem(cacheKey, JSON.stringify({ url }));
  } catch {
    /* storage full or blocked: ignore */
  }

  const image = document.createElement("img");
  image.src = url;
  image.alt = anime.title + " anime poster";
  image.loading = "lazy";
  image.decoding = "async";
  image.addEventListener("error", () => image.remove(), { once: true });

  poster.querySelector(".poster-fallback")?.remove();
  poster.prepend(image);
}

function createFallbackPoster(anime) {
  const fallback = document.createElement("div");
  fallback.className = "poster-fallback";
  const colors = anime.grad || ["#312e81", "#080811"];
  fallback.style.background = `linear-gradient(160deg, ${colors[0]}, ${colors[1]})`;
  fallback.textContent = anime.title;
  if (typeof AniVerseFonts !== "undefined") AniVerseFonts.apply(fallback, anime.title, anime.genres);
  return fallback;
}

function createPoster(anime) {
  const poster = document.createElement("div");
  poster.className = "poster";

  if (anime.img) {
    const image = document.createElement("img");
    image.src = anime.img;
    image.alt = anime.title + " anime poster";
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("error", () => {
      image.remove();
      poster.prepend(createFallbackPoster(anime));
      hydratePosterCover(anime, poster);
    });
    poster.appendChild(image);
  } else {
    poster.appendChild(createFallbackPoster(anime));
    hydratePosterCover(anime, poster);
  }

  return poster;
}

function createAnimeCard(anime) {
  const card = document.createElement("a");
  card.className = "anime-card";
  card.href = `anime.html?id=${anime.id}`;

  const poster = createPoster(anime);

  const rating = document.createElement("span");
  rating.className = "rating";
  rating.textContent = anime.soon ? "Coming soon" : formatBadge(anime.score);
  poster.appendChild(rating);

  const title = document.createElement("h3");
  title.textContent = anime.title;
  if (typeof AniVerseFonts !== "undefined") AniVerseFonts.apply(title, anime.title, anime.genres);

  const genres = document.createElement("p");
  genres.textContent = anime.genres.slice(0, 3).join(" • ");

  const meta = document.createElement("p");
  meta.className = "meta";

  if (anime.startText) {
    meta.textContent = anime.startText;
  } else if (anime.next) {
    meta.textContent = `Ep ${anime.next.episode} airs in ${timeUntil(anime.next.airingAt)}`;
  } else if (anime.episodes !== null) {
    meta.textContent = `${anime.episodes} ${anime.episodes === 1 ? "episode" : "episodes"}`;
  } else {
    meta.textContent = anime.ongoing ? "Ongoing" : "Episode count unavailable";
  }

  card.append(poster, title, genres, meta);

  // Link and button are siblings (a button inside a link is invalid HTML)
  const wrap = document.createElement("div");
  wrap.className = "card-wrap";
  wrap.append(card, createSaveButton(anime));
  return wrap;
}


// ======================================
// LOADING SKELETON (grey shimmering card shown while a section loads)
// ======================================

function createLoadingSkeleton() {
  const card = document.createElement("div");
  card.className = "anime-card loading-card";
  card.setAttribute("aria-hidden", "true");
  card.innerHTML =
    '<div class="poster skeleton"></div>' +
    '<div class="skeleton-title"></div>' +
    '<div class="skeleton-copy"></div>';
  return card;
}


// ======================================
// RENDER A FEED
// ======================================

function renderFeed(feed) {
  const grid = $("#" + feed.name + "Grid");
  if (!grid) return;

  const moreBox = $("#" + feed.name + "More");

  grid.replaceChildren();
  moreBox?.replaceChildren();

  const message = text => {
    const p = document.createElement("p");
    p.className = "empty";
    p.textContent = text;
    return p;
  };

  const makeButton = (label, onClick, disabled = false) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "load-more";
    button.textContent = label;
    button.disabled = disabled;
    button.addEventListener("click", onClick);
    return button;
  };

  // Tell screen readers the section is still loading
  grid.setAttribute("aria-busy", String(!feed.loaded && !feed.error));

  // First load not finished yet: show skeleton cards
  if (!feed.loaded && !feed.error) {
    const count = Math.min(feed.perPage, 8);
    for (let i = 0; i < count; i++) {
      grid.appendChild(createLoadingSkeleton());
    }
    return;
  }

  // First load failed
  if (feed.error && feed.items.length === 0) {
    grid.appendChild(message("Couldn't load this section right now."));
    moreBox?.appendChild(makeButton("Try again", () => loadFeed(feed, true)));
    return;
  }

  if (feed.items.length === 0) {
    grid.appendChild(
      message(activeGenre === "All" ? "Nothing here yet." : `No ${activeGenre} anime here yet.`)
    );
    return;
  }

  feed.items.forEach(anime => grid.appendChild(createAnimeCard(anime)));

  if (!moreBox) return;

  if (feed.error) {
    moreBox.appendChild(makeButton("Couldn't load more. Try again", () => loadFeed(feed)));
  } else if (feed.hasNext) {
    moreBox.appendChild(
      feed.loading
        ? makeButton("Loading...", () => {}, true)
        : makeButton("Load more", () => loadFeed(feed))
    );
  }
}


// ======================================
// START FEEDS (lazy: a section loads when it is near the screen)
// ======================================

function startFeed(feed) {
  if (feed.started) return;
  feed.started = true;
  loadFeed(feed, true);
}

function initFeeds() {
  const feeds = Object.values(FEEDS);

  feeds.forEach(renderFeed); // shows "Loading..." placeholders

  if (!("IntersectionObserver" in window)) {
    feeds.forEach(startFeed);
    return;
  }

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      observer.unobserve(entry.target);
      startFeed(FEEDS[entry.target.dataset.feed]);
    });
  }, { rootMargin: "500px 0px" });

  feeds.forEach(feed => {
    const section = $("#" + feed.name);
    if (!section) return;
    section.dataset.feed = feed.name;
    observer.observe(section);
  });
}


// ======================================
// CATEGORY FILTER (asks AniList for that genre)
// ======================================

const categoryList = $("#categoryList");

function reloadFilteredFeeds() {
  const parts = [];
  if (activeGenre !== "All") parts.push(activeGenre);
  if (activeFilters.status !== "All") parts.push(activeFilters.status.toLowerCase().replaceAll("_", " "));
  if (activeFilters.format !== "All") parts.push(activeFilters.format);
  if (activeFilters.season !== "All") parts.push(activeFilters.season.toLowerCase());
  if (activeFilters.year !== "All") parts.push(activeFilters.year === "older" ? "2019 and earlier" : activeFilters.year);
  if (activeFilters.score > 0) parts.push(`${(activeFilters.score / 10).toFixed(1)}+ rating`);

  const note = $("#filterNote");
  if (note) note.textContent = parts.length ? `Filters: ${parts.join(" · ")}` : "";

  Object.values(FEEDS).forEach(feed => {
    if (feed.started) loadFeed(feed, true);
  });
}

if (categoryList) {
  categoryList.addEventListener("click", event => {
    const button = event.target.closest(".cat-btn");
    if (!button) return;

    activeGenre = button.dataset.genre;

    document.querySelectorAll(".cat-btn").forEach(b =>
      b.classList.toggle("active", b === button)
    );

    reloadFilteredFeeds();
  });
}

const filterIds = {
  statusFilter: "status",
  formatFilter: "format",
  seasonFilter: "season",
  yearFilter: "year",
  scoreFilter: "score",
  sortFilter: "sort"
};

Object.entries(filterIds).forEach(([id, key]) => {
  const control = $("#" + id);
  if (!control) return;

  control.addEventListener("change", () => {
    activeFilters[key] = key === "score"
      ? Number(control.value)
      : control.value;
    reloadFilteredFeeds();
  });
});

$("#resetFilters")?.addEventListener("click", () => {
  activeGenre = "All";
  activeFilters.status = "All";
  activeFilters.format = "All";
  activeFilters.season = "All";
  activeFilters.year = "All";
  activeFilters.score = 0;
  activeFilters.sort = "feed";

  document.querySelectorAll(".cat-btn").forEach(button =>
    button.classList.toggle("active", button.dataset.genre === "All")
  );
  Object.entries(filterIds).forEach(([id, key]) => {
    const control = $("#" + id);
    if (!control) return;
    control.value = key === "score" ? "0" : "All";
  });
  $("#sortFilter") && ($("#sortFilter").value = "feed");
  reloadFilteredFeeds();
});


// ======================================
// SEARCH MODAL (live AniList search)
// ======================================

const modal = $("#searchModal");
const input = $("#searchInput");
const results = $("#searchResults");
const searchButton = $(".search-btn");
const searchClose = $("#searchClose");

let searchTimer = null;
let searchCounter = 0;

function openSearch() {
  if (!modal || !input) return;
  modal.hidden = false;
  input.value = "";
  results?.replaceChildren();
  input.focus();
}

function closeSearch() {
  if (!modal) return;
  modal.hidden = true;
  searchButton?.focus();
}

searchButton?.addEventListener("click", openSearch);
searchClose?.addEventListener("click", closeSearch);
modal?.addEventListener("click", e => { if (e.target === modal) closeSearch(); });

function showSearchMessage(text) {
  if (!results) return;
  const p = document.createElement("p");
  p.className = "empty";
  p.textContent = text;
  results.replaceChildren(p);
}

function displaySearchResults(items) {
  if (!results) return;
  results.replaceChildren();

  if (items.length === 0) {
    showSearchMessage("No matching anime found.");
    return;
  }

  items.forEach(item => {
    const link = document.createElement("a");
    link.href = `anime.html?id=${item.id}`;

    const title = document.createElement("span");
    title.textContent = item.title;

    const rating = document.createElement("small");
    rating.textContent = item.score !== null ? formatScore(item.score) : "Not rated";

    link.append(title, rating);
    results.appendChild(link);
  });
}

async function searchAniList(term) {
  const myCount = ++searchCounter;

  const query = `
    query ($search: String) {
      Page(perPage: 8) {
        media(search: $search, type: ANIME, isAdult: false, sort: SEARCH_MATCH) {
          id
          title { english romaji }
          averageScore
        }
      }
    }`;

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ query, variables: { search: term } })
    });

    if (!response.ok) throw new Error("Search failed: " + response.status);

    const json = await response.json();
    if (myCount !== searchCounter) return; // user kept typing

    const media = json.data?.Page?.media || [];

    displaySearchResults(media.map(m => ({
      id: m.id,
      title: m.title?.english || m.title?.romaji || "Untitled",
      score: typeof m.averageScore === "number" ? m.averageScore : null
    })));

  } catch (error) {
    console.error("AniVerse search error:", error);
    if (myCount !== searchCounter) return;

    const t = term.toLowerCase();
    displaySearchResults(
      allLoadedItems().filter(a =>
        a.title.toLowerCase().includes(t) ||
        a.genres.some(g => g.toLowerCase().includes(t))
      )
    );
  }
}

input?.addEventListener("input", () => {
  const term = input.value.trim();
  clearTimeout(searchTimer);

  if (term.length < 2) {
    searchCounter++;
    results?.replaceChildren();
    return;
  }

  showSearchMessage("Searching...");
  searchTimer = setTimeout(() => searchAniList(term), 400);
});


// ======================================
// NEW EPISODE ALERTS (for anime in your watchlist)
// ======================================

function readSeen() {
  try {
    const value = JSON.parse(localStorage.getItem(SEEN_KEY) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

function writeSeen(seen) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  } catch {
    /* ignore */
  }
}

function showAlertBar(updates) {
  const bar = $("#alertBar");
  if (!bar) return;

  bar.replaceChildren();

  const text = document.createElement("span");
  text.append("🔔 New episode out: ");

  updates.slice(0, 3).forEach((u, i) => {
    if (i > 0) text.append(", ");
    const link = document.createElement("a");
    link.href = `anime.html?id=${u.id}`;
    link.textContent = `${u.title} (Ep ${u.episode})`;
    text.appendChild(link);
  });

  if (updates.length > 3) text.append(` and ${updates.length - 3} more`);

  const dismiss = document.createElement("button");
  dismiss.type = "button";
  dismiss.textContent = "Dismiss";
  dismiss.addEventListener("click", () => {
    const seen = readSeen();
    updates.forEach(u => { seen[u.id] = u.episode; });
    writeSeen(seen);
    bar.hidden = true;
    bar.replaceChildren();
  });

  bar.append(text, dismiss);
  bar.hidden = false;
}

async function checkWatchlistAlerts() {
  const bar = $("#alertBar");
  if (!bar || typeof AniVerseWatchlist === "undefined") return;

  const ids = AniVerseWatchlist.get().slice(0, 50);
  if (ids.length === 0) {
    bar.hidden = true;
    return;
  }

  const query = `
    query ($ids: [Int]) {
      Page(perPage: 50) {
        media(id_in: $ids, type: ANIME, status: RELEASING) {
          id
          title { english romaji }
          nextAiringEpisode { episode }
        }
      }
    }`;

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ query, variables: { ids } })
    });

    if (!response.ok) throw new Error("Alert check failed: " + response.status);

    const result = await response.json();
    const media = result.data?.Page?.media || [];

    const seen = readSeen();
    const updates = [];
    let changed = false;

    media.forEach(m => {
      if (!m.nextAiringEpisode) return;

      const latest = m.nextAiringEpisode.episode - 1; // newest episode already out
      if (latest < 1) return;

      if (seen[m.id] === undefined) {
        seen[m.id] = latest; // first time: set the starting point, no alert
        changed = true;
      } else if (latest > seen[m.id]) {
        updates.push({
          id: m.id,
          title: m.title?.english || m.title?.romaji || "Untitled",
          episode: latest
        });
      }
    });

    if (changed) writeSeen(seen);

    if (updates.length > 0) showAlertBar(updates);
    else bar.hidden = true;

  } catch (error) {
    console.error("AniVerse alert error:", error);
  }
}


// ======================================
// MOBILE NAVIGATION
// ======================================

const menuButton = $(".menu-btn");
const nav = $("#main-nav");
const navbar = $(".navbar");

function closeMenu() {
  if (!nav || !menuButton) return;
  nav.classList.remove("open");
  menuButton.setAttribute("aria-expanded", "false");
}

if (menuButton && nav) {
  menuButton.addEventListener("click", () => {
    const isOpen = nav.classList.toggle("open");
    menuButton.setAttribute("aria-expanded", String(isOpen));
  });

  nav.addEventListener("click", e => {
    if (e.target.closest("a")) closeMenu();
  });
}

document.addEventListener("click", e => {
  if (navbar && !navbar.contains(e.target)) closeMenu();
});

document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (modal && !modal.hidden) closeSearch();
  closeMenu();
});


// ======================================
// HERO IMAGE (banner comes from AniList, so no other site is hotlinked)
// ======================================

async function loadHeroImage() {
  const img = $(".hero-bg");
  if (!img) return;

  const id = Number(img.dataset.animeId) || 21;
  const cacheKey = `aniverse-hero-v1:${id}`;

  try {
    let url = null;

    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
      if (cached && cached.url && Date.now() - cached.time < 24 * 36e5) url = cached.url;
    } catch {
      /* ignore bad cache */
    }

    if (!url) {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({
          query: `query ($id: Int) { Media(id: $id, type: ANIME) { bannerImage coverImage { extraLarge } } }`,
          variables: { id }
        })
      });

      if (!response.ok) throw new Error("Hero request failed: " + response.status);

      const result = await response.json();
      const media = result.data?.Media;
      url = media?.bannerImage || media?.coverImage?.extraLarge || null;

      if (url) {
        try {
          localStorage.setItem(cacheKey, JSON.stringify({ time: Date.now(), url }));
        } catch {
          /* ignore */
        }
      }
    }

    if (!url || !url.startsWith("https://")) {
      img.remove();
      return;
    }

    img.addEventListener("error", () => img.remove(), { once: true });
    img.src = url;
    img.hidden = false;

  } catch (error) {
    console.error("AniVerse hero error:", error);
    img.remove();
  }
}


// ======================================
// START
// ======================================

initFeeds();
loadHeroImage();

// Hero title uses the One Piece style font
if (typeof AniVerseFonts !== "undefined") {
  AniVerseFonts.apply($(".hero-content h1"), "One Piece", ["Adventure"]);
}

checkWatchlistAlerts();
setInterval(checkWatchlistAlerts, ALERT_CHECK_MINUTES * 60 * 1000);
window.addEventListener("watchlistchange", checkWatchlistAlerts);
