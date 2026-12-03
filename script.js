// AniVerse anime data
const ANIME = [
  { id:1, title:"One Piece", genres:["Action","Adventure"], rating:8.7, eps:1100, section:"trending", img:"https://api.otakubinge.com/storage/media/anime/one-piece/876b7f67264411b2-preview.webp", url:"https://myanimelist.net/anime/21/One_Piece" },
  { id:2, title:"Naruto Shippuden", genres:["Action","Adventure"], rating:8.3, eps:500, section:"trending", img:"https://i.pinimg.com/736x/5b/30/08/5b30086b59a38d0b63f804ffce31a87f.jpg", url:"https://myanimelist.net/anime/1735/Naruto__Shippuuden" },
  { id:3, title:"Demon Slayer", genres:["Action","Fantasy"], rating:8.4, eps:26, section:"trending", img:"https://image.tmdb.org/t/p/original/xUfRZu2mi8jH6SzQEJGP6tjBuYj.jpg", url:"https://myanimelist.net/anime/38000/Kimetsu_no_Yaiba" },
  { id:4, title:"Jujutsu Kaisen", genres:["Action","Fantasy"], rating:8.6, eps:24, section:"trending", img:"https://image.tmdb.org/t/p/original/uyyMrkDgjnpGFM9dnJEYlUya7O0.jpg", url:"https://myanimelist.net/anime/40748/Jujutsu_Kaisen" },
  { id:5, title:"Attack on Titan", genres:["Action","Mystery"], rating:9.0, eps:87, section:"popular", grad:["#7f1d1d","#111827"], url:"https://myanimelist.net/anime/16498/Shingeki_no_Kyojin" },
  { id:6, title:"Death Note", genres:["Mystery"], rating:8.6, eps:37, section:"popular", grad:["#312e81","#000000"], url:"https://myanimelist.net/anime/1535/Death_Note" },
  { id:7, title:"Your Name", genres:["Romance","Fantasy"], rating:8.8, eps:1, section:"popular", grad:["#0ea5e9","#a855f7"], url:"https://myanimelist.net/anime/32281/Kimi_no_Na_wa" },
  { id:8, title:"Kaguya-sama: Love Is War", genres:["Romance","Comedy"], rating:8.4, eps:37, section:"popular", grad:["#be185d","#1e1b4b"], url:"https://myanimelist.net/anime/37999/Kaguya-sama_wa_Kokurasetai__Tensai-tachi_no_Renai_Zunousen" }
];

const $ = (selector, root = document) => root.querySelector(selector);
let activeGenre = "All";

function card(anime) {
  const poster = anime.img
    ? `<img src="${anime.img}" alt="${anime.title} poster" loading="lazy">`
    : `<div class="poster-fallback" style="background:linear-gradient(160deg,${anime.grad[0]},${anime.grad[1]})">${anime.title}</div>`;

  return `<a class="anime-card" href="${anime.url}" target="_blank" rel="noopener">
    <div class="poster">${poster}<span class="rating">★ ${anime.rating}</span></div>
    <h3>${anime.title}</h3>
    <p>${anime.genres.join(" • ")}</p>
    <p class="meta">${anime.eps} ${anime.eps === 1 ? "episode" : "episodes"}</p>
  </a>`;
}

function render() {
  ["trending", "popular"].forEach(section => {
    const grid = document.getElementById(section + "Grid");
    const matches = ANIME.filter(anime => anime.section === section && (activeGenre === "All" || anime.genres.includes(activeGenre)));
    grid.innerHTML = matches.length
      ? matches.map(card).join("")
      : `<p class="empty">No ${activeGenre} anime here yet.</p>`;
  });

  document.getElementById("filterNote").textContent = activeGenre === "All" ? "" : `Showing: ${activeGenre}`;
}

const categoryList = document.getElementById("categoryList");
categoryList.addEventListener("click", event => {
  const button = event.target.closest(".cat-btn");
  if (!button) return;
  activeGenre = button.dataset.genre;
  document.querySelectorAll(".cat-btn").forEach(item => item.classList.toggle("active", item === button));
  render();
});

const modal = document.getElementById("searchModal");
const input = document.getElementById("searchInput");
const results = document.getElementById("searchResults");

function openSearch() {
  modal.hidden = false;
  input.value = "";
  results.innerHTML = "";
  input.focus();
}

function closeSearch() {
  modal.hidden = true;
  document.querySelector(".search-btn").focus();
}

document.querySelector(".search-btn").addEventListener("click", openSearch);
document.getElementById("searchClose").addEventListener("click", closeSearch);
modal.addEventListener("click", event => { if (event.target === modal) closeSearch(); });
document.addEventListener("keydown", event => { if (event.key === "Escape" && modal.hidden === false) closeSearch(); });

input.addEventListener("input", () => {
  const query = input.value.trim().toLowerCase();
  if (!query) {
    results.replaceChildren();
    return;
  }

  const hits = ANIME.filter(anime =>
    anime.title.toLowerCase().includes(query) ||
    anime.genres.some(genre => genre.toLowerCase().includes(query))
  );

  if (!hits.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = `No results for "${input.value}".`;
    results.replaceChildren(empty);
    return;
  }

  results.innerHTML = hits.map(anime =>
    `<a href="${anime.url}" target="_blank" rel="noopener"><span>${anime.title}</span><small>★ ${anime.rating}</small></a>`
  ).join("");
});

const menuButton = document.querySelector(".menu-btn");
const nav = document.getElementById("main-nav");
menuButton.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  menuButton.setAttribute("aria-expanded", String(open));
});
nav.addEventListener("click", event => {
  if (event.target.tagName === "A") {
    nav.classList.remove("open");
    menuButton.setAttribute("aria-expanded", "false");
  }
});

render();
