
(function () {
  "use strict";

  const SUPABASE_URL =
    "https://vngblxdxpxwdwutbbear.supabase.co";

  const SUPABASE_KEY =
    "sb_publishable_Y5KAX64RxlPxgOcoshT7Vw_9TJr_RPU";

  const path = window.location.pathname;

  // Never track admin pages.
  if (
    path.includes("admin.html") ||
    path.includes("admin-login.html")
  ) {
    return;
  }

  const CONSENT_KEY = "aniverse_analytics_consent";
  const VISITOR_KEY = "aniverse_visitor_id";

  function showPrivacyNotice() {
    if (localStorage.getItem(CONSENT_KEY) !== null) {
      return;
    }

    const notice = document.createElement("div");

    notice.style.cssText = `
      position: fixed;
      bottom: 15px;
      left: 15px;
      right: 15px;
      z-index: 99999;
      background: #171717;
      color: white;
      padding: 18px;
      border-radius: 12px;
      font-family: Arial, sans-serif;
      box-shadow: 0 4px 20px rgba(0,0,0,.3);
    `;

    notice.innerHTML = `
      <p style="margin:0 0 12px;font-size:14px;line-height:1.5">
        AniVerse uses optional anonymous analytics to understand
        how the website is used. No analytics tracking happens
        unless you agree. Read our
        <a href="privacy.html" style="color:#9d8cff">Privacy Policy</a>.
      </p>

      <button id="aniverse-accept"
        style="padding:10px 14px;margin-right:8px;cursor:pointer">
        Accept analytics
      </button>

      <button id="aniverse-reject"
        style="padding:10px 14px;cursor:pointer">
        Reject
      </button>
    `;

    document.body.appendChild(notice);

    document.getElementById("aniverse-accept").onclick = function () {
      localStorage.setItem(CONSENT_KEY, "accepted");
      notice.remove();
      trackVisit();
    };

    document.getElementById("aniverse-reject").onclick = function () {
      localStorage.setItem(CONSENT_KEY, "rejected");
      notice.remove();
    };
  }

  function getVisitorId() {
    let id = localStorage.getItem(VISITOR_KEY);

    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(VISITOR_KEY, id);
    }

    return id;
  }

  function loadSupabase() {
    return new Promise((resolve, reject) => {
      if (window.supabase?.createClient) {
        resolve();
        return;
      }

      const script = document.createElement("script");
      script.src =
        "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  async function trackVisit() {
    try {
      await loadSupabase();

      const client = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY
      );

      const { error } = await client.rpc(
        "track_aniverse_visit",
        {
          p_visitor_id: getVisitorId(),
          p_page_path: path
        }
      );

      if (error) {
        console.error("AniVerse analytics error:", error.message);
      }
    } catch (error) {
      console.error("AniVerse analytics unavailable:", error);
    }
  }

  try {
    if (
      window.localStorage &&
      window.crypto?.randomUUID
    ) {
      showPrivacyNotice();
    }
  } catch (error) {
    console.warn("AniVerse privacy settings unavailable.");
  }
})();
