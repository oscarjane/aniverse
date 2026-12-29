
/* AniVerse Phase 1 — Homepage application
   Uses AniList GraphQL. Existing watchlist.js remains optional and untouched. */
(() => {
  'use strict';

  const API = 'https://graphql.anilist.co';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const cache = new Map();

  const GENRES = [
    ['Action', '⚔️', 'High-stakes battles and intense adventures.'],
    ['Adventure', '🧭', 'Journeys into extraordinary worlds.'],
    ['Comedy', '😂', 'Laugh-out-loud stories and characters.'],
    ['Drama', '🎭', 'Emotional stories that stay with you.'],
    ['Fantasy', '✨', 'Magic, myths and impossible worlds.'],
    ['Horror', '👁️', 'Dark stories and unsettling mysteries.'],
    ['Mystery', '🔎', 'Secrets waiting to be uncovered.'],
    ['Music', '🎵', 'Stories powered by music and performance.'],
    ['Psychological', '🧠', 'Mind games and complex characters.'],
    ['Romance', '💗', 'Love, relationships and connection.'],
    ['Sci-Fi', '🚀', 'Technology and futures beyond imagination.'],
    ['Slice of Life', '☕', 'Everyday moments and human stories.'],
    ['Sports', '🏆', 'Competition, teamwork and determination.'],
    ['Thriller', '🕵️', 'Suspense and unexpected twists.'],
    ['Mecha', '🤖', 'Pilots, machines and giant robots.'],
    ['Mahou Shoujo', '🌙', 'Magical heroes and transformation.']
  ];

  const fields = `
    id
    title { english romaji }
    description(asHtml:false)
    averageScore
    episodes
    status
    format
    genres
    season
    seasonYear
    coverImage { extraLarge large }
    bannerImage
    startDate { year month day }
    nextAiringEpisode { episode airingAt timeUntilAiring }
    siteUrl
  `;

  const queries = {
    trending: `Page(perPage:18) {
      media(type:ANIME, isAdult:false, sort:TRENDING_DESC) {
        ${fields}
      }
    }`,

    airing: `Page(perPage:18) {
      media(type:ANIME, isAdult:false, status:RELEASING, sort:UPDATED_AT_DESC) {
        ${fields}
      }
    }`,

    popular: `Page(perPage:18) {
      media(type:ANIME, isAdult:false, sort:POPULARITY_DESC) {
        ${fields}
      }
    }`,

    toprated: `Page(perPage:18) {
      media(type:ANIME, isAdult:false, sort:SCORE_DESC, averageScore_greater:1) {
        ${fields}
      }
    }`,

    upcoming: `Page(perPage:18) {
      media(type:ANIME, isAdult:false, status:NOT_YET_RELEASED, sort:POPULARITY_DESC) {
        ${fields}
      }
    }`
  };

  const seasonFor = date => {
    const m = date.getMonth();
    return m < 3 ? 'WINTER' : m < 6 ? 'SPRING' : m < 9 ? 'SUMMER' : 'FALL';
  };

  async function gql(query, variables = {}) {
    const response = await fetch(API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({ query, variables })
    });

    if (!response.ok) {
      throw new Error(`AniList returned ${response.status}`);
    }

    const json = await response.json();

    if (json.errors?.length) {
      throw new Error(json.errors[0].message || 'AniList query failed');
    }

    return json.data;
  }

  const titleOf = a =>
    a.title?.english || a.title?.romaji || 'Untitled anime';

  const scoreOf = a =>
    typeof a.averageScore === 'number'
      ? (a.averageScore / 10).toFixed(1)
      : '—';

  const safeText = value =>
    String(value || '').replace(/<[^>]*>/g, '').trim();

  const synopsis = value =>
    safeText(value).replace(/\s+/g, ' ').slice(0, 190);

  function announce(message) {
    const region = $('#statusMessage');
    if (region) region.textContent = message;
  }

  function card(anime, compact = false) {
    const a = document.createElement('article');
    a.className = `anime-card${compact ? ' compact-card' : ''}`;

    const link = document.createElement('a');
    link.className = 'poster-link';
    link.href = `anime.html?id=${anime.id}`;
    link.setAttribute('aria-label', `View ${titleOf(anime)}`);

    const img = document.createElement('img');
    img.className = 'anime-poster';
    img.loading = 'lazy';
    img.src = anime.coverImage?.large || anime.coverImage?.extraLarge || '';
    img.alt = `${titleOf(anime)} poster`;
    img.onerror = () => {
      img.style.visibility = 'hidden';
    };

    link.append(img);

    const meta = document.createElement('div');
    meta.className = 'anime-card-meta';

    const title = document.createElement('a');
    title.className = 'anime-card-title';
    title.href = `anime.html?id=${anime.id}`;
    title.textContent = titleOf(anime);

    const details = document.createElement('div');
    details.className = 'anime-card-details';
    details.textContent = `★ ${scoreOf(anime)} · ${anime.episodes || '?'} eps`;

    meta.append(title, details);

    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'save-btn';
    save.textContent = '＋';
    save.setAttribute('aria-label', `Add ${titleOf(anime)} to watchlist`);

    const list = window.AniVerseWatchlist;

    if (list?.has?.(anime.id)) {
      save.classList.add('saved');
      save.textContent = '✓';
    }

    save.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();

      if (!window.AniVerseWatchlist?.toggle) {
        announce('Watchlist is unavailable right now.');
        return;
      }

      window.AniVerseWatchlist.toggle(anime.id);

      const active = window.AniVerseWatchlist.has?.(anime.id);
      save.classList.toggle('saved', !!active);
      save.textContent = active ? '✓' : '＋';
    });

    a.append(link, meta, save);
    return a;
  }

  function renderGrid(id, items) {
    const target = document.getElementById(id);
    if (!target) return;

    target.replaceChildren();

    if (!items?.length) {
      const message = document.createElement('p');
      message.className = 'section-message';
      message.textContent = 'No anime found for this section.';
      target.append(message);
      return;
    }

    items.forEach(item => target.append(card(item)));
  }

  function showSectionError(id, error) {
    const el = document.getElementById(id);

    if (el) {
      el.innerHTML =
        '<p class="section-message">This section could not load. Please try again later.</p>';
    }

    console.warn(`AniVerse ${id}:`, error);
  }

  async function loadFeed(name, target) {
    try {
      const data = await gql(`query { ${queries[name]} }`);
      const items = data.Page.media || [];

      cache.set(name, items);
      const targetId = target || {
        trending: 'trendingGrid',
        airing: 'airingGrid',
        popular: 'popularGrid',
        toprated: 'topratedGrid',
        upcoming: 'upcomingGrid'
      }[name];

      if (targetId) {
        renderGrid(targetId, items);
      }

      return items;
    } catch (error) {
      showSectionError(target, error);
      return [];
    }
  }

  function buildGenres() {
    const grid = $('#genreGrid');
    if (!grid) return;

    grid.replaceChildren();

    GENRES.forEach(([genre, emoji, desc]) => {
      const a = document.createElement('a');
      a.className = 'genre-card';

      const apiGenre = genre === 'Sci-Fi' ? 'Sci-Fi' : genre;
      a.href = `index.html?genre=${encodeURIComponent(apiGenre)}#trending`;

      a.innerHTML = `
        <span class="genre-icon" aria-hidden="true">${emoji}</span>
        <span class="genre-name"></span>
        <span class="genre-description"></span>
      `;

      $('.genre-name', a).textContent =
        genre === 'Sci-Fi' ? 'Science Fiction' : genre;

      $('.genre-description', a).textContent = desc;

      grid.append(a);
    });
  }

  function setSpotlight(items) {
    const slides = $('#spotlightSlides');
    const dots = $('#spotlightDots');

    if (!slides || !items?.length) return;

    let index = 0;
    let timer = null;
    let paused = false;

    slides.replaceChildren();
    dots?.replaceChildren();

    const slideEls = items.slice(0, 5).map((item, i) => {
      const section = document.createElement('article');
      section.className = 'spotlight-slide';

      section.style.backgroundImage =
        `linear-gradient(90deg,rgba(8,7,17,.98) 0%,rgba(8,7,17,.78) 48%,rgba(8,7,17,.12) 100%),url("${item.bannerImage || item.coverImage?.extraLarge || ''}")`;

      const content = document.createElement('div');
      content.className = 'spotlight-copy';

      const eyebrow = document.createElement('p');
      eyebrow.className = 'spotlight-eyebrow';
      eyebrow.textContent = 'ANIVERSE SPOTLIGHT';

      const h = document.createElement('h1');
      h.textContent = titleOf(item);

      const info = document.createElement('p');
      info.className = 'spotlight-meta';
      info.textContent =
        `★ ${scoreOf(item)} · ${item.episodes || '?'} episodes · ${item.status?.replaceAll('_', ' ') || 'Anime'}`;

      const genres = document.createElement('p');
      genres.className = 'spotlight-genres';
      genres.textContent = (item.genres || []).slice(0, 4).join(' · ');

      const desc = document.createElement('p');
      desc.className = 'spotlight-description';
      desc.textContent =
        synopsis(item.description) || 'Discover this anime on AniVerse.';

      const actions = document.createElement('div');
      actions.className = 'spotlight-actions';

      const watch = document.createElement('a');
      watch.className = 'primary-btn';
      watch.href = `watch.html?id=${item.id}`;
      watch.textContent = '▶ Watch Now';

      const more = document.createElement('a');
      more.className = 'secondary-btn';
      more.href = `anime.html?id=${item.id}`;
      more.textContent = 'More Info';

      const add = document.createElement('button');
      add.className = 'secondary-btn spotlight-save';
      add.type = 'button';
      add.textContent = '＋ Watchlist';

      add.addEventListener('click', () => {
        if (window.AniVerseWatchlist?.toggle) {
          window.AniVerseWatchlist.toggle(item.id);

          add.textContent =
            window.AniVerseWatchlist.has?.(item.id)
              ? '✓ Added'
              : '＋ Watchlist';
        } else {
          announce('Watchlist is unavailable right now.');
        }
      });

      actions.append(watch, more, add);
      content.append(eyebrow, h, info, genres, desc, actions);
      section.append(content);
      slides.append(section);

      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'spotlight-dot';
      dot.setAttribute('aria-label', `Show featured anime ${i + 1}`);

      dot.addEventListener('click', () => {
        index = i;
        show();
        restart();
      });

      dots?.append(dot);

      return section;
    });

    function show() {
      slideEls.forEach((s, i) => {
        s.hidden = i !== index;
      });

      $$('.spotlight-dot', dots || document).forEach((d, i) => {
        d.classList.toggle('active', i === index);
      });
    }

    function restart() {
      clearInterval(timer);

      if (!paused) {
        timer = setInterval(() => {
          index = (index + 1) % slideEls.length;
          show();
        }, 6500);
      }
    }

    $('#spotlightPrev')?.addEventListener('click', () => {
      index = (index + slideEls.length - 1) % slideEls.length;
      show();
      restart();
    });

    $('#spotlightNext')?.addEventListener('click', () => {
      index = (index + 1) % slideEls.length;
      show();
      restart();
    });

    const pause = () => {
      paused = true;
      clearInterval(timer);
    };

    const resume = () => {
      paused = false;
      restart();
    };

    $('#spotlight')?.addEventListener('mouseenter', pause);
    $('#spotlight')?.addEventListener('mouseleave', resume);
    $('#spotlight')?.addEventListener('focusin', pause);
    $('#spotlight')?.addEventListener('focusout', resume);

    let startX = 0;

    $('#spotlight')?.addEventListener('touchstart', e => {
      startX = e.changedTouches[0].clientX;
      pause();
    }, { passive: true });

    $('#spotlight')?.addEventListener('touchend', e => {
      const delta = e.changedTouches[0].clientX - startX;

      if (Math.abs(delta) > 45) {
        index =
          (index + (delta < 0 ? 1 : slideEls.length - 1)) % slideEls.length;
        show();
      }

      resume();
    }, { passive: true });

    show();
    restart();
  }

  async function loadRecentlyUpdated() {
    const target = $('#recentlyUpdatedGrid');
    if (!target) return;

    try {
      const data = await gql(`
        query {
          Page(perPage:30) {
            airingSchedules(notYetAired:false, sort:TIME_DESC) {
              airingAt
              episode
              media {
                id
                title { english romaji }
                averageScore
                episodes
                status
                coverImage { large }
              }
            }
          }
        }
      `);

      const rows = (data.Page.airingSchedules || [])
        .filter(x => x.media && x.airingAt * 1000 <= Date.now())
        .slice(0, 12);

      target.replaceChildren();

      if (!rows.length) {
        target.innerHTML =
          '<p class="section-message">No recent episode schedule is available.</p>';
        return;
      }

      rows.forEach(row => {
        const item = card(row.media, true);

        const note = document.createElement('p');
        note.className = 'episode-note';
        note.textContent =
          `Episode ${row.episode} · ${new Date(row.airingAt * 1000).toLocaleString(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short'
          })}`;

        item.querySelector('.anime-card-meta')?.append(note);
        target.append(item);
      });
    } catch (error) {
      showSectionError('recentlyUpdatedGrid', error);
    }
  }

  function initSearch() {
    const modal = $('#searchModal');
    const input = $('#searchInput');
    const results = $('#searchResults');

    let timer = null;
    let request = 0;

    const open = () => {
      if (!modal || !input) return;

      modal.hidden = false;
      input.value = '';
      results?.replaceChildren();
      input.focus();
    };

    const close = () => {
      if (modal) {
        modal.hidden = true;
        $('.search-btn')?.focus();
      }
    };

    $('.search-btn')?.addEventListener('click', open);
    $('#searchClose')?.addEventListener('click', close);

    modal?.addEventListener('click', e => {
      if (e.target === modal) close();
    });

    input?.addEventListener('input', () => {
      clearTimeout(timer);

      const term = input.value.trim();
      const id = ++request;

      if (term.length < 2) {
        results?.replaceChildren();
        return;
      }

      if (results) results.textContent = 'Searching AniList…';

      timer = setTimeout(async () => {
        try {
          const data = await gql(`
            query ($term: String) {
              Page(perPage:8) {
                media(
                  search:$term,
                  type:ANIME,
                  isAdult:false,
                  sort:SEARCH_MATCH
                ) {
                  id
                  title { english romaji }
                  averageScore
                }
              }
            }
          `, { term });

          if (id !== request || !results) return;

          results.replaceChildren();

          (data.Page.media || []).forEach(m => {
            const a = document.createElement('a');
            a.href = `anime.html?id=${m.id}`;

            const t = document.createElement('span');
            t.textContent = titleOf(m);

            const r = document.createElement('small');
            r.textContent = m.averageScore
              ? `★ ${(m.averageScore / 10).toFixed(1)}`
              : 'Not rated';

            a.append(t, r);
            results.append(a);
          });

          if (!results.children.length) {
            results.textContent = 'No matching anime found.';
          }
        } catch (e) {
          if (id === request && results) {
            results.textContent = 'Search is temporarily unavailable.';
          }
        }
      }, 350);
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && modal && !modal.hidden) {
        close();
      }
    });
  }

  function initMobileMenu() {
    const button = $('.menu-btn');
    const nav = $('#main-nav');
    const bar = $('.navbar');

    if (!button || !nav) return;

    const close = () => {
      nav.classList.remove('open');
      button.setAttribute('aria-expanded', 'false');
    };

    button.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      button.setAttribute('aria-expanded', String(open));
    });

    nav.addEventListener('click', e => {
      if (e.target.closest('a')) close();
    });

    document.addEventListener('click', e => {
      if (bar && !bar.contains(e.target)) close();
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') close();
    });
  }

  function initFilters() {
    const params = new URLSearchParams(location.search);
    const requested = params.get('genre');

    if (requested) {
      const select = $('#genreFilter');

      if (select) select.value = requested;

      $$('.category-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.genre === requested);
      });
    }

    const panel = $('#advancedFilters');

    $('#filterToggle')?.addEventListener('click', () => {
      if (panel) {
        panel.hidden = !panel.hidden;
        $('#filterToggle').setAttribute(
          'aria-expanded',
          String(!panel.hidden)
        );
      }
    });

    $('#clearFilters')?.addEventListener('click', () => {
      $$('#advancedFilters select').forEach(s => {
        s.value = '';
      });

      if ($('#genreFilter')) $('#genreFilter').value = '';

      announce('Filters cleared.');
    });

    $('#applyFilters')?.addEventListener('click', () => {
      const p = new URLSearchParams();
      const genre = $('#genreFilter')?.value;

      if (genre) p.set('genre', genre);

      const year = $('#yearFilter')?.value;
      if (year) p.set('year', year);

      location.href =
        `index.html${p.size ? '?' + p.toString() : ''}#trending`;
    });

    $$('.category-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const genre = btn.dataset.genre || 'All';

        $$('.category-btn').forEach(b => {
          b.classList.toggle('active', b === btn);
        });

        const all = [...cache.values()].flat();
        const unique = [
          ...new Map(all.map(x => [x.id, x])).values()
        ];

        const filtered = genre === 'All'
          ? unique
          : unique.filter(a => a.genres?.includes(genre));

        renderGrid('trendingGrid', filtered.slice(0, 18));
      });
    });
  }

  function initHeaderActions() {
    $('#headerFilters')?.addEventListener('click', () => {
      const panel = $('#advancedFilters');

      if (panel) {
        panel.hidden = false;

        $('#filterToggle')?.setAttribute('aria-expanded', 'true');

        $('#catalogue-filters')?.scrollIntoView({
          behavior: 'smooth'
        });
      }
    });

    $('#notificationsButton')?.addEventListener('click', () => {
      const bar = $('#alertBar');

      if (bar && !bar.hidden) {
        bar.scrollIntoView({
          behavior: 'smooth',
          block: 'center'
        });
      } else {
        announce('No new notifications right now.');
      }
    });
  }

  function initBackTop() {
    const btn = $('#backToTop');
    if (!btn) return;

    const update = () => {
      btn.hidden = window.scrollY < 500;
    };

    window.addEventListener('scroll', update, { passive: true });
    update();

    btn.addEventListener('click', () => {
      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      });
    });
  }

  
function initNavActive() {
  const path = location.pathname.split('/').pop() || 'index.html';

  $$('.mobile-bottom-nav a').forEach(a => {
    if (a.getAttribute('href') === path) {
      a.classList.add('active');
      a.setAttribute('aria-current', 'page');
    } else {
      a.classList.remove('active');
      a.removeAttribute('aria-current');
    }
  });
}

// ======================================
// INITIALIZE ANIVERSE
// ======================================

async function init() {
  buildGenres();

  initSearch();
  initMobileMenu();
  initFilters();
  initHeaderActions();
  initBackTop();
  initNavActive();

  const trending = await loadFeed('trending', 'trendingGrid');
  loadFeed('airing');
  loadFeed('popular');
  loadFeed('toprated');
  loadFeed('upcoming');

  setSpotlight(trending);
  loadRecentlyUpdated();
}

// ======================================
// START APPLICATION
// ======================================

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

})();

 
