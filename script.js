// ======================================
// AniVerse - Live Anime Database
// Data from the AniList GraphQL API
// ======================================

const API_URL = "https://graphql.anilist.co";
const CACHE_KEY = "aniverse-cache-v2";
const CACHE_HOURS = 24;

// Catalogue: AniList IDs (find any ID in the anilist.co/anime/<ID> URL).
// Verify each ID once by opening anilist.co/anime/<ID>.
const ANIME_SEEDS = [
  { anilistId: 21,     title: "One Piece",                section: "trending", genres: ["Action", "Adventure"], grad: ["#7f1d1d", "#111827"] },
  { anilistId: 1735,   title: "Naruto Shippuden",         section: "trending", genres: ["Action", "Adventure"], grad: ["#ea580c", "#111827"] },
  { anilistId: 101922, title: "Demon Slayer",             section: "trending", genres: ["Action", "Fantasy"],   grad: ["#166534", "#111827"] },
  { anilistId: 113415, title: "Jujutsu Kaisen",           section: "trending", genres: ["Action", "Fantasy"],   grad: ["#312e81", "#111827"] },
  { anilistId: 16498,  title: "Attack on Titan",          section: "popular",  genres: ["Action", "Mystery"],   grad: ["#7f1d1d", "#111827"] },
  { anilistId: 1535,   title: "Death Note",               section: "popular",  genres: ["Mystery"],             grad: ["#312e81", "#000000"] },
  { anilistId: 21519,  title: "Your Name",                section: "popular",  genres: ["Romance", "Fantasy"],  grad: ["#0ea5e9", "#a855f7"] },
  { anilistId: 101921, title: "Kaguya-sama: Love Is War", section: "popular",  genres: ["Romance", "Comedy"],   grad: ["#be185d", "#1e1b4b"] }
];

const $ = (selector, root = document) => root.querySelector(selector);

let activeGenre = "All";

// Local catalogue first: no invented ratings
let ANIME = ANIME_SEEDS.map(seed => ({
  ...seed,
  id: seed.anilistId,
  score: null,
  episodes: null,
  img: null,
  url: `https://anilist.co/anime/${seed.anilistId}`
}));


// ======================================
// HELPERS
// ======================================

function formatScore(score) {
  return score !== null && score !== undefined
    ? `★ ${(score / 10).toFixed(1)}/10`
    : "★ Not rated";
}

function mergeMedia(seed, media) {
  return {
    ...seed,
    id: media.id,
    title: media.title?.english || media.title?.romaji || seed.title,
    score: typeof media.averageScore === "number" ? media.averageScore : null,
    episodes: media.episodes ?? null,
    genres: media.genres?.length ? media.genres : seed.genres,
    img: media.coverImage?.extraLarge || media.coverImage?.large || null,
    url: media.siteUrl || seed.url
  };
}


// ======================================
// LOAD ANIME (ID lookup + 24h cache)
// ======================================

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw);
    const ageHours = (Date.now() - cached.time) / 36e5;
    return ageHours < CACHE_HOURS ? cached.data : null;
  } catch {
    return null;
  }
}

function writeCache(data) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ time: Date.now(), data }));
  } catch {
    /* storage full or blocked: ignore */
  }
}

function applyMedia(mediaById) {
  ANIME = ANIME_SEEDS.map(seed => {
    const media = mediaById[seed.anilistId];
    return media
      ? mergeMedia(seed, media)
      : {
          ...seed,
          id: seed.anilistId,
          score: null,
          episodes: null,
          img: null,
          url: `https://anilist.co/anime/${seed.anilistId}`
        };
  });
  render();
}

async function loadAnimeData() {
  const cached = readCache();

  if (cached) {
    applyMedia(cached);
    return;
  }

  const fields = ANIME_SEEDS.map((seed, i) => `
    a${i}: Media(id: ${seed.anilistId}, type: ANIME) {
      id
      title { english romaji }
      averageScore
      episodes
      coverImage { large extraLarge }
      genres
      siteUrl
    }`).join("\n");

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ query: `query { ${fields} }` })
    });

    if (!response.ok) throw new Error("AniList request failed: " + response.status);

    const result = await response.json();
    if (!result.data) throw new Error("No anime data received.");

    const mediaById = {};
    ANIME_SEEDS.forEach((seed, i) => {
      const media = result.data["a" + i];
      if (media) mediaById[seed.anilistId] = media;
    });

    writeCache(mediaById);
    applyMedia(mediaById);

  } catch (error) {
    console.error("AniVerse API error:", error);
    // Local catalogue stays on screen.
  }
}


// ======================================
// POSTERS + CARDS
// ======================================

function createFallbackPoster(anime) {
  const fallback = document.createElement("div");
  fallback.className = "poster-fallback";
  const colors = anime.grad || ["#312e81", "#080811"];
  fallback.style.background = `linear-gradient(160deg, ${colors[0]}, ${colors[1]})`;
  fallback.textContent = anime.title;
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
    });
    poster.appendChild(image);
  } else {
    poster.appendChild(createFallbackPoster(anime));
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
  rating.textContent = formatScore(anime.score);
  poster.appendChild(rating);

  const title = document.createElement("h3");
  title.textContent = anime.title;

  const genres = document.createElement("p");
  genres.textContent = anime.genres.join(" • ");

  const episodes = document.createElement("p");
  episodes.className = "meta";
  episodes.textContent =
    anime.episodes !== null
      ? `${anime.episodes} ${anime.episodes === 1 ? "episode" : "episodes"}`
      : "Episode count unavailable";

  card.append(poster, title, genres, episodes);
  return card;
}


// ======================================
// RENDER + CATEGORY FILTER
// ======================================

function render() {
  ["trending", "popular"].forEach(section => {
    const grid = $("#" + section + "Grid");
    if (!grid) return;

    const list = ANIME.filter(a =>
      a.section === section &&
      (activeGenre === "All" || a.genres.includes(activeGenre))
    );

    grid.replaceChildren();

    if (list.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = `No ${activeGenre} anime here yet.`;
      grid.appendChild(empty);
      return;
    }

    list.forEach(a => grid.appendChild(createAnimeCard(a)));
  });

  const note = $("#filterNote");
  if (note) note.textContent = activeGenre === "All" ? "" : `Showing: ${activeGenre}`;
}

const categoryList = $("#categoryList");

if (categoryList) {
  categoryList.addEventListener("click", event => {
    const button = event.target.closest(".cat-btn");
    if (!button) return;

    activeGenre = button.dataset.genre;
    document.querySelectorAll(".cat-btn").forEach(b =>
      b.classList.toggle("active", b === button)
    );
    render();
  });
}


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

function showMessage(text) {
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
    showMessage("No matching anime found.");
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
          siteUrl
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

    // Ignore outdated responses (user kept typing)
    if (myCount !== searchCounter) return;

    const media = json.data?.Page?.media || [];

    displaySearchResults(media.map(m => ({
      id: m.id,
      title: m.title?.english || m.title?.romaji || "Untitled",
      score: typeof m.averageScore === "number" ? m.averageScore : null,
      url: m.siteUrl
    })));

  } catch (error) {
    console.error("AniVerse search error:", error);
    if (myCount !== searchCounter) return;

    // Fall back to the local catalogue
    const t = term.toLowerCase();
    displaySearchResults(
      ANIME.filter(a =>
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

  showMessage("Searching...");
  searchTimer = setTimeout(() => searchAniList(term), 400);
});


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
// START
// ======================================

render();         // show the catalogue instantly
loadAnimeData();  // then upgrade with live AniList data
