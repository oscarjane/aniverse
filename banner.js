/* AniVerse phone banner add-on. Does not change script.js or style.css. */
(() => {
  if (!matchMedia('(max-width:760px)').matches) return;
  const box = document.getElementById('spotlightSlides');
  if (!box) return;

  const style = document.createElement('style');
  style.textContent = `
    .spotlight{margin:0 calc(50% - 50vw) 30px!important;border:0;border-radius:0}
    .spotlight,.spotlight-slide{min-height:78vh}
    .spotlight-slide{background-position:center top;align-items:flex-end}
    .spotlight-copy{width:100%;max-width:none;padding:90px 18px 48px;text-align:center;
      background:linear-gradient(transparent,#080711 75%)}
    .spotlight-description{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .spotlight-actions{justify-content:center;gap:8px}
    .spotlight-arrow{display:none!important}
    .spotlight-dots{left:50%;transform:translateX(-50%)}
    .navbar{padding:8px 10px!important;gap:4px!important}
    .brand{font-size:1rem}
    .search-label{display:none!important}
    .navbar .search-btn,.navbar .icon-btn,.navbar .menu-btn{
      width:36px!important;min-width:36px!important;height:36px!important;padding:0!important}
  `;
  document.head.append(style);

  async function useCovers() {
    const slides = [...box.querySelectorAll('.spotlight-slide')];
    const ids = slides.map(s =>
      Number(new URL(s.querySelector('a[href*="id="]').href).searchParams.get('id')));
    if (!ids.length) return;
    try {
      const res = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: 'query($ids:[Int]){Page(perPage:10){media(id_in:$ids){id coverImage{extraLarge}}}}',
          variables: { ids }
        })
      });
      const list = (await res.json()).data.Page.media;
      slides.forEach((s, i) => {
        const a = list.find(m => m.id === ids[i]);
        if (a) s.style.backgroundImage = `url("${a.coverImage.extraLarge}")`;
      });
    } catch (e) {
      console.warn('Phone banner: kept the original pictures', e);
    }
  }

  new MutationObserver(useCovers).observe(box, { childList: true });
  if (box.children.length) useCovers();
})();
