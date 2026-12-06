// ======================================
// AniVerse title fonts
// Gives each anime title a font that matches its mood or style.
// 1) Known shows are matched by name (this also covers sequels and movies).
// 2) Everything else is matched by genre.
// 3) If nothing matches, the title keeps the normal site font.
// Fonts come from Google Fonts (see the <link> tag in each page).
// ======================================

const AniVerseFonts = (() => {
  const FONTS = {
    gothic:     { family: '"UnifrakturCook", "Old English Text MT", serif',      weight: 700, spacing: "0.5px" },
    western:    { family: '"Rye", Georgia, serif',                               weight: 400, spacing: "0.5px" },
    marker:     { family: '"Permanent Marker", "Comic Sans MS", cursive',        weight: 400, spacing: "0.5px" },
    epic:       { family: '"Cinzel", Georgia, serif',                            weight: 700, spacing: "0.5px" },
    script:     { family: '"Dancing Script", "Brush Script MT", cursive',        weight: 700, spacing: "0" },
    comic:      { family: '"Bangers", Impact, "Arial Narrow", sans-serif',       weight: 400, spacing: "1px" },
    tech:       { family: '"Orbitron", "Segoe UI", sans-serif',                  weight: 700, spacing: "0.5px" },
    cute:       { family: '"Fredoka", "Trebuchet MS", sans-serif',               weight: 600, spacing: "0" },
    typewriter: { family: '"Special Elite", "Courier New", monospace',           weight: 400, spacing: "0" }
  };

  // Known shows (lowercase text that appears in the title)
  const BY_TITLE = [
    ["death note", "gothic"], ["tokyo ghoul", "gothic"], ["hellsing", "gothic"], ["berserk", "gothic"],
    ["one piece", "western"], ["cowboy bebop", "western"], ["trigun", "western"],
    ["naruto", "marker"], ["bleach", "marker"], ["dragon ball", "marker"], ["hunter x hunter", "marker"],
    ["haikyu", "marker"], ["jujutsu", "marker"],
    ["attack on titan", "epic"], ["shingeki", "epic"], ["fullmetal", "epic"], ["demon slayer", "epic"],
    ["kimetsu", "epic"], ["fate/", "epic"],
    ["your name", "script"], ["kaguya", "script"], ["violet evergarden", "script"],
    ["my hero academia", "comic"], ["boku no hero", "comic"], ["one punch", "comic"], ["chainsaw man", "comic"],
    ["steins;gate", "tech"], ["code geass", "tech"], ["sword art online", "tech"], ["psycho-pass", "tech"],
    ["spy x family", "cute"], ["detective conan", "typewriter"], ["monster", "typewriter"]
  ];

  // Everything else: the first genre found in this list decides the font
  const BY_GENRE = [
    ["Horror", "gothic"], ["Psychological", "typewriter"], ["Mystery", "typewriter"],
    ["Sci-Fi", "tech"], ["Mecha", "tech"], ["Fantasy", "epic"], ["Romance", "script"],
    ["Comedy", "cute"], ["Slice of Life", "cute"], ["Music", "script"],
    ["Sports", "marker"], ["Action", "comic"], ["Adventure", "western"]
  ];

  function pick(title, genres) {
    const t = String(title || "").toLowerCase();

    for (const [keyword, key] of BY_TITLE) {
      if (t.includes(keyword)) return FONTS[key];
    }

    if (Array.isArray(genres)) {
      for (const [genre, key] of BY_GENRE) {
        if (genres.includes(genre)) return FONTS[key];
      }
    }

    return null;
  }

  // Sets the font on an element (does nothing harmful if no font matches)
  function apply(element, title, genres) {
    if (!element || !element.style) return;

    const font = pick(title, genres);

    if (!font) {
      element.style.fontFamily = "";
      element.style.fontWeight = "";
      element.style.letterSpacing = "";
      return;
    }

    element.style.fontFamily = font.family;
    element.style.fontWeight = String(font.weight);
    element.style.letterSpacing = font.spacing;
  }

  return { pick, apply };
})();
