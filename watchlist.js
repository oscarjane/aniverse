// ======================================
// AniVerse Watchlist (saved in this browser)
// API: get() has(id) add(id) remove(id) toggle(id) count()
// Fires a "watchlistchange" event on window when the list changes
// (including changes made in another tab).
// ======================================

const AniVerseWatchlist = {
  key: "aniverseWatchlist",

  get() {
    try {
      const saved = JSON.parse(localStorage.getItem(this.key) || "[]");
      if (!Array.isArray(saved)) return [];
      return [...new Set(saved.map(Number).filter(id =>
        Number.isInteger(id) && id > 0
      ))];
    } catch {
      return [];
    }
  },

  _save(list) {
    try {
      localStorage.setItem(this.key, JSON.stringify(list));
    } catch {
      return false; // storage full, blocked, or private mode
    }
    window.dispatchEvent(new CustomEvent("watchlistchange", { detail: list }));
    return true;
  },

  has(id) {
    return this.get().includes(Number(id));
  },

  count() {
    return this.get().length;
  },

  add(id) {
    id = Number(id);
    if (!Number.isInteger(id) || id <= 0) return false;

    const saved = this.get();
    if (saved.includes(id)) return true;

    saved.push(id);
    return this._save(saved);
  },

  remove(id) {
    id = Number(id);
    return this._save(this.get().filter(savedId => savedId !== id));
  },

  // Returns true if the anime is saved AFTER the toggle
  toggle(id) {
    if (this.has(id)) this.remove(id);
    else this.add(id);
    return this.has(id);
  }
};

// Keep every open tab in sync
window.addEventListener("storage", event => {
  // event.key is null when the whole storage was cleared
  if (event.key === null || event.key === AniVerseWatchlist.key) {
    window.dispatchEvent(new CustomEvent("watchlistchange"));
  }
});
