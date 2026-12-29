(async () => {
  const box = document.getElementById("avHero");
  const $ = s => box.querySelector(s);
  const query = `{Page(perPage:6){media(type:ANIME,sort:TRENDING_DESC,isAdult:false){
    id title{english romaji} coverImage{extraLarge} averageScore genres description(asHtml:false)}}}`;
  try {
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query })
    });
    const list = (await res.json()).data.Page.media;
    let i = 0;
    const show = () => {
      const a = list[i++ % list.length];
      const name = a.title.english || a.title.romaji;
      $("img").src = a.coverImage.extraLarge;
      $("img").alt = name;
      $("h2").textContent = name;
      $(".av-meta").textContent = [a.averageScore && "★ " + a.averageScore / 10, ...a.genres.slice(0, 2)].filter(Boolean).join(" · ");
      $(".av-desc").textContent = (a.description || "").replace(/<[^>]*>/g, "");
      $(".av-link").href = "anime.html?id=" + a.id;
    };
    show();
    box.hidden = false;
    setInterval(show, 6000);
  } catch (e) {
    console.warn("Banner failed, keeping the old one", e);
  }
})();
