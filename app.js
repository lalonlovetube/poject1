// =====================================================================
// InstantXP / GameTopUp BD — Unified Storefront Engine v2
// - Instant stale-while-revalidate rendering (ZERO blank screen!)
// - 100% wired to Admin Panel settings (Theme, Coupons, Notice, Popup,
//   Maintenance, Out-of-Stock, Old Price, Dynamic Payments, Info Pages)
// - Server-authoritative orders via Supabase Edge Functions & RPCs
// - Full Customer Auth (Google + Email/Password + Wallet + My Orders)
// - Safe XSS/URL sanitization via window.IXPSecurity
// =====================================================================

(async function () {
  const Sec = window.IXPSecurity;
  const Backend = window.IXPBackend;
  const CFG = window.APP_CONFIG || {};
  const B = document.body.dataset || {};
  const $ = (id) => document.getElementById(id);
  const esc = Sec.escHtml;
  const safeUrl = Sec.safeUrl;
  const fmt = Sec.formatBDT;

  const CACHE_KEY = "ixp_store_cache_v2";
  const LOCAL_ORDERS_KEY = "ixp_local_orders_v2";

  // Build initial store state immediately (no blocking network wait!)
  function defaultStore() {
    return {
      settings: {
        branding: { ...(CFG.site || {}) },
        notice: { ...(CFG.notice || {}) },
        popup: { ...(CFG.popup || {}) },
        theme: { ...(CFG.theme || {}), colors: { ...((CFG.theme && CFG.theme.colors) || {}) } },
        checkout: { ...(CFG.checkout || {}) },
      },
      sections: JSON.parse(JSON.stringify(window.DEFAULT_SECTIONS || [])),
      games: JSON.parse(JSON.stringify(window.DEFAULT_GAMES || [])),
      banners: JSON.parse(JSON.stringify(window.DEFAULT_BANNERS || [])),
      paymentMethods: JSON.parse(JSON.stringify(window.DEFAULT_PAYMENT_METHODS || [])),
      pages: JSON.parse(JSON.stringify(window.DEFAULT_INFO_PAGES || {})),
    };
  }

  function mergeStore(base, live) {
    if (!live || typeof live !== "object") return base;
    const out = { ...base };
    if (live.settings && typeof live.settings === "object") {
      out.settings = {
        branding: { ...base.settings.branding, ...(live.settings.branding || {}) },
        notice: { ...base.settings.notice, ...(live.settings.notice || {}) },
        popup: { ...base.settings.popup, ...(live.settings.popup || {}) },
        theme: {
          ...base.settings.theme,
          ...(live.settings.theme || {}),
          colors: { ...base.settings.theme.colors, ...((live.settings.theme && live.settings.theme.colors) || {}) },
        },
        checkout: { ...base.settings.checkout, ...(live.settings.checkout || {}) },
      };
    }
    if (Array.isArray(live.sections) && live.sections.length) out.sections = live.sections;
    if (Array.isArray(live.games) && live.games.length) out.games = live.games;
    if (Array.isArray(live.banners) && live.banners.length) out.banners = live.banners;
    if (Array.isArray(live.paymentMethods) && live.paymentMethods.length) out.paymentMethods = live.paymentMethods;
    if (live.pages && typeof live.pages === "object") out.pages = { ...base.pages, ...live.pages };
    return out;
  }

  let store = defaultStore();
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
    if (cached) store = mergeStore(store, cached);
  } catch {}

  let sessionUser = null;
  let sessionProfile = null;
  let toastTimer = null;
  const toastEl = document.createElement("div");
  toastEl.className = "toast";
  toastEl.setAttribute("role", "status");
  toastEl.setAttribute("aria-live", "polite");
  document.body.appendChild(toastEl);

  window.toast = (msg) => {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 3000);
  };

  function copyTxt(txt, label = "কপি হয়েছে") {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => window.toast(`✅ ${label}: ${txt}`)).catch(() => fallbackCopy(txt, label));
    } else {
      fallbackCopy(txt, label);
    }
  }
  function fallbackCopy(txt, label) {
    const ta = document.createElement("textarea");
    ta.value = txt;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); window.toast(`✅ ${label}: ${txt}`); } catch { window.toast("কপি করা যায়নি"); }
    ta.remove();
  }

  function applyTheme() {
    const th = store.settings.theme || {};
    const c = th.colors || {};
    const root = document.documentElement.style;
    const map = {
      "--bg": c.bg,
      "--bg-glow": c.bgGlow,
      "--surface": c.surface,
      "--card": c.card,
      "--card-hover": c.cardHover,
      "--primary": c.primary,
      "--primary-2": c.primary2,
      "--accent": c.accent,
      "--text": c.text,
      "--muted": c.muted,
      "--success": c.success,
      "--warning": c.warning,
      "--danger": c.danger,
    };
    Object.entries(map).forEach(([k, v]) => {
      if (v) root.setProperty(k, Sec.safeColor(v, "#7c3aed"));
    });
    const rad = Math.max(0, Math.min(28, Number(th.radius ?? 16)));
    root.setProperty("--radius", `${rad}px`);
    root.setProperty("--font", `'${Sec.sanitizeFont(th.fontFamily)}', 'Poppins', system-ui, sans-serif`);
    const noticeBg = store.settings.notice && store.settings.notice.bg;
    if (noticeBg) root.setProperty("--notice-bg", Sec.safeColor(noticeBg, "#6d28d9"));
  }

  function getLocalOrders() {
    try { return JSON.parse(localStorage.getItem(LOCAL_ORDERS_KEY) || "[]"); } catch { return []; }
  }
  function saveLocalOrder(o) {
    try {
      const list = getLocalOrders().filter((x) => x.orderCode !== o.orderCode);
      list.unshift(o);
      localStorage.setItem(LOCAL_ORDERS_KEY, JSON.stringify(list.slice(0, 40)));
    } catch {}
  }

  function renderLogo(brand) {
    const name = esc(brand.siteName || "InstantXP");
    const src = safeUrl(brand.logoUrl, "");
    if (src && src !== "#") {
      return `<img src="${esc(src)}" alt="${name}" data-fallback-name="${name}"><span class="logo-wordmark">${name}</span>`;
    }
    return `<span class="logo-wordmark">${name}</span>`;
  }

  function attachImageFallbacks(container) {
    if (!container) return;
    container.querySelectorAll("img").forEach((img) => {
      img.addEventListener("error", () => {
        img.remove();
      }, { once: true });
    });
  }

  function renderChrome() {
    const brand = store.settings.branding || {};
    const live = Backend && Backend.isConfigured();
    const waHref = safeUrl(Sec.waUrl(brand.whatsapp, "আসসালামু আলাইকুম, আমি একটি অর্ডার/সাপোর্ট বিষয়ে জানতে চাই।"));

    const accountLabel = sessionUser
      ? esc((sessionProfile?.full_name || sessionUser.email || "Account").split(" ")[0].slice(0, 12))
      : "Login";

    const headerEl = $("site-header");
    if (headerEl) {
      headerEl.innerHTML = `
        ${!live ? `<div class="mode-banner">🧪 <strong>Preview Mode:</strong> টেস্ট/ডেমো ডেটা দেখানো হচ্ছে। লাইভ অর্ডার ও লগইন চালু করতে <code>config.js</code>-এ Supabase Key বসান (<a href="admin.html">Admin Panel</a>)।</div>` : ""}
        <header class="site-header">
          <div class="wrap nav">
            <a href="index.html" class="logo" aria-label="${esc(brand.siteName || "InstantXP")} Home">${renderLogo(brand)}</a>
            <div class="top-search" role="search">
              <input id="gsearch" type="search" placeholder="গেম খুঁজুন (Free Fire, PUBG, MLBB...)" aria-label="Search games">
            </div>
            <button type="button" class="mobile-menu-btn" id="mobMenuToggle" aria-label="Toggle Menu" aria-expanded="false">☰</button>
            <ul class="nav-links" id="navLinks">
              <li><a href="index.html#games">Topup</a></li>
              <li><a href="track.html">Track Order</a></li>
              <li><a href="#contact">Contact</a></li>
              <li><a class="btn sm pill ${sessionUser ? "line" : ""}" href="account.html">${sessionUser ? `👤 ${accountLabel}` : "👤 Login"}</a></li>
            </ul>
          </div>
        </header>`;
      attachImageFallbacks(headerEl);

      const mobBtn = $("mobMenuToggle");
      const navUl = $("navLinks");
      if (mobBtn && navUl) {
        mobBtn.addEventListener("click", () => {
          const open = navUl.classList.toggle("open");
          mobBtn.setAttribute("aria-expanded", String(open));
          mobBtn.textContent = open ? "✕" : "☰";
        });
      }

      const gs = $("gsearch");
      if (gs) {
        gs.addEventListener("input", (e) => {
          if (B.page === "home") filterGames(e.target.value);
        });
        gs.addEventListener("keydown", (e) => {
          if (e.key === "Enter" && B.page !== "home") {
            location.href = "index.html?q=" + encodeURIComponent(e.target.value.trim()) + "#games";
          }
        });
      }
    }

    const activePayText = (store.paymentMethods || [])
      .filter((m) => m.active !== false)
      .slice(0, 4)
      .map((m) => `${esc(m.label)}: <b style="color:var(--text)">${esc(m.number || m.type)}</b>`)
      .join(" · ");

    const footerEl = $("site-footer");
    if (footerEl) {
      footerEl.innerHTML = `
        <footer id="contact" class="site-footer">
          <div class="wrap">
            <div class="fg">
              <div>
                <a href="index.html" class="logo">${renderLogo(brand)}</a>
                <h4>${esc(brand.footerTitle || brand.siteName || "InstantXP")}</h4>
                <p style="color:var(--text)">${esc(brand.footerTagline || brand.tagline || "")}</p>
                <h4>নোটিশ:</h4>
                <p>${esc(brand.footerNotice || "")}</p>
                <p><b style="color:var(--danger)">বিশেষ সতর্কতা:</b> ${esc(brand.footerWarn || "")}</p>
              </div>
              <div>
                <h3>Contact Us</h3>
                <a class="ct" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">
                  <div class="ci">✈</div>
                  <div><b>Support Helpline ✔</b><span>${esc(brand.hours || "24/7")}</span></div>
                </a>
                <div class="ct">
                  <div class="ci" style="background:var(--primary)">☎</div>
                  <div><b>${esc(brand.phone || "")}</b><span>${esc(brand.email || "")}</span></div>
                </div>
                <div class="ct">
                  <div class="ci" style="background:#059669">⌂</div>
                  <div><b>Address</b><span>${esc(brand.address || "")}</span></div>
                </div>
                ${activePayText ? `<p style="margin-top:12px;font-size:.82rem">${activePayText}</p>` : ""}
                <p style="margin-top:10px;display:flex;gap:14px;flex-wrap:wrap">
                  ${brand.facebook ? `<a href="${esc(safeUrl(brand.facebook))}" target="_blank" rel="noopener noreferrer" style="color:var(--accent)"><b>Facebook</b></a>` : ""}
                  ${brand.youtube ? `<a href="${esc(safeUrl(brand.youtube))}" target="_blank" rel="noopener noreferrer" style="color:var(--accent)"><b>YouTube</b></a>` : ""}
                  ${brand.telegram ? `<a href="${esc(safeUrl(brand.telegram))}" target="_blank" rel="noopener noreferrer" style="color:var(--accent)"><b>Telegram</b></a>` : ""}
                  ${brand.discord ? `<a href="${esc(safeUrl(brand.discord))}" target="_blank" rel="noopener noreferrer" style="color:var(--accent)"><b>Discord</b></a>` : ""}
                </p>
              </div>
            </div>
            <div class="links">
              <a href="info-about.html">About Us</a>
              <a href="info-terms.html">Terms &amp; Conditions</a>
              <a href="info-privacy.html">Privacy Policy</a>
              <a href="info-refund.html">Refund Policy</a>
              <a href="track.html">Track Order</a>
              <a href="account.html">My Account</a>
              <a href="admin.html">Admin</a>
            </div>
            <div class="copy">All Rights Reserved © ${esc(brand.year || 2026)} ${esc(brand.siteName || "InstantXP")}</div>
          </div>
        </footer>
        <a class="help" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp Support">
          <span class="pill">💬 সাহায্য লাগবে?</span>
          <span class="rd">🎧</span>
        </a>`;
      attachImageFallbacks(footerEl);
    }
  }

  function filterGames(val) {
    const q = String(val || "").trim().toLowerCase();
    let totalVisible = 0;
    document.querySelectorAll("#games .tile").forEach((t) => {
      const match = (t.dataset.name || "").includes(q);
      t.style.display = match ? "" : "none";
      if (match) totalVisible++;
    });
    document.querySelectorAll("#games .sec").forEach((sec) => {
      const hasVisible = [...sec.querySelectorAll(".tile")].some((t) => t.style.display !== "none");
      sec.style.display = hasVisible ? "" : "none";
    });
    const empty = $("noSearchResults");
    if (empty) empty.hidden = totalVisible > 0;
  }

  function gameUrl(g) {
    if (g.file) return safeUrl(g.file, `game.html?slug=${encodeURIComponent(g.slug)}`);
    const staticFiles = new Set([
      "free-fire", "pubg-mobile", "mobile-legends", "clash-of-clans",
      "cod-mobile", "roblox", "pubg-pc", "valorant", "cod-warzone", "pc-games",
    ]);
    return staticFiles.has(g.slug) ? `${g.slug}.html` : `game.html?slug=${encodeURIComponent(g.slug)}`;
  }

  function checkMaintenance() {
    const brand = store.settings.branding || {};
    if (brand.maintenanceMode && (!sessionProfile || sessionProfile.role !== "admin")) {
      const target = $("home") || $("main");
      if (target) {
        target.innerHTML = `<div class="maint-screen"><div class="card" style="max-width:480px;text-align:center">
          <div style="font-size:3rem;margin-bottom:10px">🛠️</div>
          <h1>Maintenance Mode</h1>
          <p style="color:var(--muted);margin-top:8px">${esc(brand.maintenanceMsg || "ওয়েবসাইট আপডেট চলছে। একটু পর আবার চেষ্টা করুন।")}</p>
          <a class="btn pill" style="margin-top:18px" href="${esc(safeUrl(Sec.waUrl(brand.whatsapp, "সাপোর্ট দরকার")))}" target="_blank" rel="noopener noreferrer">WhatsApp Support</a>
        </div></div>`;
        return true;
      }
    }
    return false;
  }

  function maybeShowPromoPopup() {
    const popup = store.settings.popup || {};
    if (!popup.enabled || B.page !== "home") return;
    if (sessionStorage.getItem("ixp_popup_seen") === "1") return;
    sessionStorage.setItem("ixp_popup_seen", "1");

    const wrap = document.createElement("div");
    wrap.className = "modal-backdrop";
    wrap.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="promoTitle">
        <div style="font-size:2.4rem;margin-bottom:8px">🎁</div>
        <h2 id="promoTitle" style="color:var(--accent)">${esc(popup.title || "Special Offer")}</h2>
        <p style="color:var(--muted);margin-top:8px">${esc(popup.message || "")}</p>
        ${popup.couponCode ? `
          <div class="oid" style="font-size:1.2rem;margin:16px 0">
            <span>${esc(popup.couponCode)}</span>
            <button type="button" class="btn sm line" id="copyPromoBtn">Copy</button>
          </div>` : ""}
        <button type="button" class="btn full pill" id="closePromoBtn">ঠিক আছে</button>
      </div>`;
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); });
    $("closePromoBtn")?.addEventListener("click", close);
    $("copyPromoBtn")?.addEventListener("click", () => copyTxt(popup.couponCode, "কুপন কপি হয়েছে"));
  }

  // ===================== PAGE RENDERERS =====================

  let slideTimer = null;

  function renderHome() {
    const hm = $("home");
    if (!hm) return;
    const brand = store.settings.branding || {};
    const notice = store.settings.notice || {};
    const slides = (store.banners || []).filter((b) => b.active !== false);
    const sections = (store.sections || []).filter((s) => s.active !== false);
    const games = (store.games || []).filter((g) => g.active !== false);

    document.title = `${brand.siteName || "InstantXP"} — ${brand.tagline || "Game Top-Up BD"}`;

    const waSupport = safeUrl(Sec.waUrl(brand.whatsapp, "আসসালামু আলাইকুম, আমার সাহায্য লাগবে।"));
    const tgHref = safeUrl(brand.telegram, "#contact");
    const grpHref = safeUrl(brand.group, "#contact");

    hm.innerHTML = `
      <div class="wrap">
        ${notice.enabled !== false && notice.text ? `
          <div class="notice" id="noticeBar">
            <div class="tag"><i></i>NOTICE</div>
            <p>${esc(notice.text)}</p>
            <button type="button" class="x" id="closeNotice" aria-label="Close notice">✕</button>
          </div>` : ""}

        ${slides.length ? `
          <div class="slider" id="slider" aria-roledescription="carousel">
            ${slides.length > 1 ? `
              <button type="button" class="snav prev" id="sprev" aria-label="Previous slide">‹</button>
              <button type="button" class="snav next" id="snext" aria-label="Next slide">›</button>` : ""}
            ${slides.map((s, i) => `
              <div class="slide ${i === 0 ? "on" : ""}">
                ${s.imageUrl ? `<img src="${esc(safeUrl(s.imageUrl, ""))}" alt="${esc(s.title)}" loading="${i === 0 ? "eager" : "lazy"}">` : ""}
                <div class="sfb">
                  ${s.tag ? `<span class="slide-tag">${esc(s.tag)}</span>` : ""}
                  <h2>${esc(s.title || "")}</h2>
                  <p>${esc(s.text || "")}</p>
                  ${s.btnText ? `<a class="btn pill" href="${esc(safeUrl(s.linkUrl || "#games"))}">${esc(s.btnText)} →</a>` : ""}
                </div>
              </div>`).join("")}
          </div>
          ${slides.length > 1 ? `<div class="dots" id="dots">${slides.map((_, i) => `<button type="button" data-i="${i}" aria-label="Slide ${i + 1}" class="${i === 0 ? "on" : ""}"></button>`).join("")}</div>` : ""}` : ""}

        <div class="quick">
          <a class="q" href="${esc(tgHref)}" target="_blank" rel="noopener noreferrer">
            <div class="ci">✈</div><div><small>Fast Support</small><b>Telegram Channel</b></div>
          </a>
          <a class="q" href="${esc(grpHref)}" target="_blank" rel="noopener noreferrer">
            <div class="ci">👥</div><div><small>Community</small><b>Join Our Group</b></div>
          </a>
          <a class="q" href="track.html">
            <div class="ci">📦</div><div><small>Live Status</small><b>Track My Order</b></div>
          </a>
          <a class="q" href="account.html">
            <div class="ci">👛</div><div><small>Customer Panel</small><b>${sessionUser ? `Wallet: ${fmt(sessionProfile?.wallet_balance || 0)}` : "Login / Sign Up"}</b></div>
          </a>
        </div>

        <div class="trust-strip">
          <div class="trust-item"><span>⚡</span><div><b>২–১০ মিনিটে ডেলিভারি</b><small>দ্রুত অটো/ম্যানুয়াল সার্ভিস</small></div></div>
          <div class="trust-item"><span>🔒</span><div><b>১০০% নিরাপদ টপ-আপ</b><small>গেম পাসওয়ার্ড প্রয়োজন নেই</small></div></div>
          <div class="trust-item"><span>💳</span><div><b>সহজ পেমেন্ট</b><small>bKash · Nagad · Rocket · Wallet</small></div></div>
          <div class="trust-item"><span>🎧</span><div><b>ডেডিকেটেড সাপোর্ট</b><small>${esc(brand.hours || "সকাল ৮টা – রাত ১২টা")}</small></div></div>
        </div>
      </div>

      <div id="games">
        ${sections.map((sec) => {
          const secGames = games.filter((g) => g.sectionId === sec.id);
          if (!secGames.length) return "";
          return `
            <section class="sec">
              <div class="wrap">
                <h2>${esc(sec.title)}</h2>
                <div class="tiles">
                  ${secGames.map((g) => `
                    <a class="tile" data-name="${esc((g.title + " " + g.slug).toLowerCase())}" href="${esc(gameUrl(g))}">
                      ${g.featured ? `<span class="tile-featured">HOT</span>` : ""}
                      <div class="im">${g.logoUrl ? `<img src="${esc(safeUrl(g.logoUrl, ""))}" alt="${esc(g.title)}" loading="lazy">` : ""}${esc(g.icon || "🎮")}</div>
                      <span class="title">${esc(g.title)}</span>
                      <small>${g.type === "pcgames" ? "Buy / Sell" : "Instant Topup"}</small>
                    </a>`).join("")}
                </div>
              </div>
            </section>`;
        }).join("")}
        <div id="noSearchResults" class="wrap no-results" hidden>😔 এই নামে কোনো গেম পাওয়া যায়নি।</div>
      </div>

      <section class="sec">
        <div class="wrap">
          <h2>Customer Support</h2>
          <div class="tiles">
            <a class="tile" href="${esc(safeUrl(Sec.waUrl(brand.whatsapp, "আসসালামু আলাইকুম, আমার TrxID সমস্যা হয়েছে।")))}" target="_blank" rel="noopener noreferrer">
              <div class="im sup">⚠️</div>
              <span class="title">TrxID সমস্যা</span>
              <small>সমাধান নিন</small>
            </a>
            <a class="tile" href="${esc(waSupport)}" target="_blank" rel="noopener noreferrer">
              <div class="im sup">🎧</div>
              <span class="title">Help Line</span>
              <small>WhatsApp Support</small>
            </a>
          </div>
        </div>
      </section>

      <section class="sec" id="recent" hidden>
        <div class="wrap">
          <div class="recent">
            <div class="rhead">
              <div><h3>Recent Orders</h3><span class="live">● Live Completed</span></div>
              <button type="button" id="rref" aria-label="Refresh recent orders">⟳</button>
            </div>
            <div id="rlist"></div>
          </div>
        </div>
      </section>`;

    attachImageFallbacks(hm);
    $("closeNotice")?.addEventListener("click", () => $("noticeBar")?.remove());

    // Safe slider (guards 0 or 1 slide cleanly)
    clearInterval(slideTimer);
    const slideEls = [...hm.querySelectorAll(".slide")];
    const dotBtns = [...hm.querySelectorAll("#dots button")];
    if (slideEls.length > 1) {
      let idx = 0;
      const go = (n) => {
        idx = (n + slideEls.length) % slideEls.length;
        slideEls.forEach((s, i) => s.classList.toggle("on", i === idx));
        dotBtns.forEach((d, i) => d.classList.toggle("on", i === idx));
      };
      $("sprev")?.addEventListener("click", () => go(idx - 1));
      $("snext")?.addEventListener("click", () => go(idx + 1));
      dotBtns.forEach((d) => d.addEventListener("click", () => go(Number(d.dataset.i))));
      slideTimer = setInterval(() => go(idx + 1), 4800);
      const slBox = $("slider");
      slBox?.addEventListener("mouseenter", () => clearInterval(slideTimer));
      slBox?.addEventListener("mouseleave", () => {
        clearInterval(slideTimer);
        slideTimer = setInterval(() => go(idx + 1), 4800);
      });
    }

    $("rref")?.addEventListener("click", loadRecentOrders);
    loadRecentOrders();

    const initQ = new URLSearchParams(location.search).get("q");
    if (initQ && $("gsearch")) {
      $("gsearch").value = initQ;
      filterGames(initQ);
    }

    maybeShowPromoPopup();
  }

  async function loadRecentOrders() {
    if (!Backend || !Backend.isConfigured()) return;
    try {
      const client = await Backend.getClient();
      if (!client) return;
      const { data } = await client.rpc("get_recent_orders", { p_limit: 8 });
      if (!Array.isArray(data) || !data.length) return;
      const box = $("recent");
      const list = $("rlist");
      if (!box || !list) return;
      list.innerHTML = data.map((o) => `
        <div class="ro">
          <i>${esc(String(o.name || "?").charAt(0).toUpperCase())}</i>
          <div>
            <b>${esc(o.name)} — ${esc(o.game || "")}</b>
            <small>${esc(o.pkg)} · ${fmt(o.price)}</small>
          </div>
          <em>✔ Done</em>
        </div>`).join("");
      box.hidden = false;
    } catch {}
  }

  function renderCategory() {
    const main = $("main");
    if (!main) return;
    const slug = B.cat || new URLSearchParams(location.search).get("slug") || "";
    const game = (store.games || []).find((g) => g.slug === slug && g.active !== false);
    const brand = store.settings.branding || {};

    if (!game) {
      main.innerHTML = `<div class="wrap"><div class="card" style="margin-top:30px;text-align:center"><h1>গেম পাওয়া যায়নি</h1><p style="color:var(--muted);margin:10px 0">এই গেমটি বর্তমানে বন্ধ আছে অথবা লিংকটি ভুল।</p><a class="btn pill" href="index.html">হোম পেজে ফিরুন</a></div></div>`;
      return;
    }

    document.title = `${game.title} | ${brand.siteName || "InstantXP"}`;
    const isPC = game.type === "pcgames";
    const items = (game.items || []).filter((it) => it.active !== false);
    let selected = null;

    main.innerHTML = `
      <div class="wrap">
        <div class="crumb"><a href="index.html">Home</a> / ${esc(game.title)}</div>
        <div class="gh">
          <div class="im">${game.logoUrl ? `<img src="${esc(safeUrl(game.logoUrl, ""))}" alt="${esc(game.title)}">` : ""}${esc(game.icon || "🎮")}</div>
          <div>
            <h1>${esc(game.title)}</h1>
            <p>${esc(game.desc || "")}</p>
          </div>
        </div>

        <div class="cols">
          <div>
            <div class="card">
              <h3><b class="step">1</b>${isPC ? "গেম সিলেক্ট করুন" : "প্যাকেজ সিলেক্ট করুন"}</h3>
              <div class="pk">
                ${items.map((it, i) => {
                  const oos = it.stock === "out_of_stock";
                  const low = it.stock === "low_stock";
                  const pct = Sec.computeDiscountPct(it.price, it.oldPrice);
                  return `
                    <button type="button" class="pkg ${oos ? "oos" : ""}" data-i="${i}" ${oos ? "disabled" : ""}>
                      ${oos ? `<span class="badge oos-badge">OUT OF STOCK</span>` : low ? `<span class="badge low-badge">LOW STOCK</span>` : it.badge ? `<span class="badge">${esc(it.badge)}</span>` : ""}
                      <b>${esc(it.name)}</b>
                      ${it.note ? `<small>${esc(it.note)}</small>` : ""}
                      <div class="pkg-price-row">
                        <em>${fmt(it.price)}</em>
                        ${it.oldPrice && Number(it.oldPrice) > Number(it.price) ? `<s>${fmt(it.oldPrice)}</s>` : ""}
                        ${pct > 0 ? `<span class="disc-chip">-${pct}%</span>` : ""}
                      </div>
                    </button>`;
                }).join("")}
              </div>
            </div>

            ${isPC ? `
              <div class="card" style="margin-top:20px">
                <h3><b class="step">💰</b>আপনার Used PC Game বিক্রি করুন</h3>
                <div class="grid2">
                  <div><label for="sg">গেমের নাম</label><input id="sg" placeholder="যেমন: GTA V"></div>
                  <div><label for="sc">প্ল্যাটফর্ম / কন্ডিশন</label><input id="sc" placeholder="Steam / Epic, কোনো সমস্যা নেই"></div>
                </div>
                <div class="grid2">
                  <div><label for="sn">আপনার নাম</label><input id="sn" placeholder="আপনার নাম"></div>
                  <div><label for="sph">ফোন নম্বর</label><input id="sph" placeholder="01XXXXXXXXX" inputmode="numeric"></div>
                </div>
                <label for="sp">প্রত্যাশিত দাম (৳)</label>
                <input id="sp" type="number" min="1" placeholder="500">
                <button type="button" class="btn full" id="sellBtn">বিক্রির রিকোয়েস্ট পাঠান</button>
                <div id="sellMsg"></div>
              </div>` : ""}
          </div>

          <div class="card sticky">
            <h3><b class="step">2</b>${esc(game.idLabel || "Player ID")}</h3>
            <label for="f-id">${esc(game.idLabel || "Player ID")}</label>
            <input id="f-id" placeholder="${esc(game.idPlaceholder || "আপনার আইডি লিখুন")}">
            ${game.requiresServerId ? `
              <label for="f-server">${esc(game.serverIdLabel || "Zone / Server ID")}</label>
              <input id="f-server" placeholder="যেমন: 1234">` : ""}
            <div class="sum" id="sum">একটি প্যাকেজ সিলেক্ট করুন।</div>
            <button type="button" class="btn full pill" id="buyBtn">Buy Now →</button>
          </div>
        </div>
      </div>`;

    attachImageFallbacks(main);

    main.querySelectorAll(".pkg:not(:disabled)").forEach((btn) => {
      btn.addEventListener("click", () => {
        main.querySelectorAll(".pkg").forEach((x) => x.classList.remove("sel"));
        btn.classList.add("sel");
        selected = items[Number(btn.dataset.i)];
        $("sum").innerHTML = `Selected: <b>${esc(selected.name)}</b><br>Total Payable: <b style="color:var(--accent);font-size:1.1rem">${fmt(selected.price)}</b>`;
      });
    });

    $("buyBtn")?.addEventListener("click", () => {
      if (!selected) return window.toast("⚠ আগে একটি প্যাকেজ সিলেক্ট করুন");
      const pid = $("f-id").value.trim();
      const sid = game.requiresServerId ? $("f-server").value.trim() : "";
      if (!pid) { $("f-id").focus(); return window.toast(`⚠ ${game.idLabel || "Player ID"} দিন`); }
      if (game.requiresServerId && !sid) { $("f-server").focus(); return window.toast(`⚠ ${game.serverIdLabel || "Zone ID"} দিন`); }

      sessionStorage.setItem("ixp_draft", JSON.stringify({
        gameSlug: game.slug,
        gameTitle: game.title,
        gameUrl: gameUrl(game),
        packageId: selected.id,
        packageName: selected.name,
        price: Number(selected.price),
        idLabel: game.idLabel,
        playerId: pid,
        serverIdLabel: game.serverIdLabel || "",
        serverId: sid,
      }));
      location.href = "order.html";
    });

    $("sellBtn")?.addEventListener("click", async () => {
      const gameName = $("sg").value.trim();
      const conditionPlatform = $("sc").value.trim();
      const sellerName = $("sn").value.trim();
      const sellerPhone = Sec.normalizePhone($("sph").value);
      const expectedPrice = Number($("sp").value || 0);
      if (!gameName || !sellerName || !Sec.isValidBdPhone(sellerPhone) || expectedPrice <= 0) {
        return window.toast("⚠ গেমের নাম, আপনার নাম, সঠিক ফোন নম্বর এবং দাম দিন");
      }
      const btn = $("sellBtn");
      btn.disabled = true;
      if (Backend.isConfigured()) {
        const client = await Backend.getClient();
        const { data } = await client.rpc("submit_sell_request", {
          p_payload: { gameName, conditionPlatform, sellerName, sellerPhone, expectedPrice },
        });
        $("sellMsg").innerHTML = data?.ok
          ? `<div class="sum ok">✅ রিকোয়েস্ট জমা হয়েছে! Ref: <b>${esc(data.refCode)}</b></div>`
          : `<div class="sum err">${esc(data?.message || "রিকোয়েস্ট পাঠানো যায়নি।")}</div>`;
      } else {
        $("sellMsg").innerHTML = `<div class="sum">Preview mode — লাইভ করতে Supabase কানেক্ট করুন অথবা <a href="${esc(safeUrl(Sec.waUrl(brand.whatsapp, `Game Sell: ${gameName} (${conditionPlatform}) ৳${expectedPrice} - ${sellerName} ${sellerPhone}`)))}" target="_blank" style="color:var(--accent)"><b>WhatsApp-এ পাঠান</b></a>।</div>`;
      }
      btn.disabled = false;
    });
  }

  function renderOrder() {
    const main = $("main");
    if (!main) return;
    let draft = null;
    try { draft = JSON.parse(sessionStorage.getItem("ixp_draft") || "null"); } catch {}
    if (!draft) { location.href = "index.html"; return; }

    const brand = store.settings.branding || {};
    const checkoutRules = store.settings.checkout || {};
    const methods = (store.paymentMethods || []).filter((m) => m.active !== false);
    if (!methods.length) {
      main.innerHTML = `<div class="wrap"><div class="card" style="margin-top:30px"><h2>কোনো পেমেন্ট মেথড সক্রিয় নেই</h2><p>Admin Panel থেকে পেমেন্ট মেথড চালু করুন।</p></div></div>`;
      return;
    }

    document.title = `Checkout — ${draft.gameTitle} | ${brand.siteName || "InstantXP"}`;

    let appliedCoupon = null;
    const idemKey = Sec.generateIdempotencyKey();

    const preName = sessionProfile?.full_name || "";
    const prePhone = sessionProfile?.phone || "";
    const preEmail = sessionUser?.email || "";

    main.innerHTML = `
      <div class="wrap">
        <div class="crumb"><a href="index.html">Home</a> / <a href="${esc(safeUrl(draft.gameUrl || "index.html"))}">${esc(draft.gameTitle)}</a> / Checkout</div>
        <div class="cols">
          <div>
            <div class="card">
              <h3><b class="step">1</b>আপনার তথ্য</h3>
              ${!sessionUser && Backend.isConfigured() ? `<div class="sum" style="margin-top:0;margin-bottom:12px">💡 <a href="account.html" style="color:var(--accent);font-weight:700">লগইন করে অর্ডার করুন</a> — সব ডিভাইস থেকে Order History ও Wallet সুবিধা পাবেন।</div>` : ""}
              <div class="grid2">
                <div><label for="o-name">আপনার নাম</label><input id="o-name" value="${esc(preName)}" placeholder="আপনার পূর্ণ নাম"></div>
                <div><label for="o-phone">ফোন নম্বর</label><input id="o-phone" value="${esc(prePhone)}" placeholder="01XXXXXXXXX" inputmode="numeric"></div>
              </div>
              <label for="o-email">ইমেইল ঠিকানা ${checkoutRules.requireEmail === false ? "(ঐচ্ছিক)" : "(অর্ডার আপডেট পাবেন)"}</label>
              <input id="o-email" type="email" value="${esc(preEmail)}" placeholder="you@example.com">
            </div>

            <div class="card" style="margin-top:20px">
              <h3><b class="step">2</b>পেমেন্ট মেথড</h3>
              <div class="mth">
                ${methods.map((m, i) => `
                  <label class="mt">
                    <input type="radio" name="pm" value="${esc(m.id)}" ${i === 0 ? "checked" : ""}>
                    <span><b>${esc(m.label)}</b><small>${esc(m.type)}${Number(m.feePercent) > 0 ? ` · +${m.feePercent}% fee` : ""}</small></span>
                  </label>`).join("")}
              </div>
              <div class="sum" id="payGuide"></div>
              <div id="manualFields">
                <div class="grid2">
                  <div>
                    <label for="o-trx">Transaction ID (TrxID)</label>
                    <input id="o-trx" placeholder="যেমন: 9K3L2M1N" style="${checkoutRules.autoUppercaseTrx !== false ? "text-transform:uppercase" : ""}">
                  </div>
                  <div>
                    <label for="o-payer">যে নম্বর থেকে পাঠিয়েছেন (ঐচ্ছিক)</label>
                    <input id="o-payer" placeholder="01XXXXXXXXX" inputmode="numeric">
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="card sticky">
            <h3>Order Summary</h3>
            <div class="rows">
              <div><span>Game</span><b>${esc(draft.gameTitle)}</b></div>
              <div><span>Package</span><b>${esc(draft.packageName)}</b></div>
              <div><span>${esc(draft.idLabel || "Player ID")}</span><b>${esc(draft.playerId)}${draft.serverId ? ` (${esc(draft.serverId)})` : ""}</b></div>
              <div><span>Package Price</span><b>${fmt(draft.price)}</b></div>
              <div id="discRow" class="disc" hidden><span>Coupon Discount</span><b id="discVal">-৳0</b></div>
              <div id="feeRow" hidden><span>Gateway Fee</span><b id="feeVal">৳0</b></div>
              <div class="tot"><span>Total Payable</span><b id="totalVal">${fmt(draft.price)}</b></div>
            </div>

            <div class="coupon-row">
              <input id="c-code" placeholder="Coupon Code (e.g. WELCOME5)">
              <button type="button" class="btn sm line" id="applyCoupon">Apply</button>
            </div>
            <div id="couponMsg" style="font-size:.78rem;margin-top:6px;color:var(--muted)"></div>

            <button type="button" class="btn full pill" id="placeBtn">Confirm &amp; Place Order</button>
            <p style="font-size:.76rem;color:var(--muted);margin-top:10px">${esc(checkoutRules.orderNote || "")}</p>
            <p style="font-size:.74rem;color:var(--muted);margin-top:6px">🔒 চূড়ান্ত দাম সার্ভার থেকে স্বয়ংক্রিয়ভাবে যাচাই করা হবে।</p>
          </div>
        </div>
      </div>`;

    const selectedMethod = () => {
      const val = main.querySelector("input[name=pm]:checked")?.value;
      return methods.find((m) => m.id === val) || methods[0];
    };

    const recalc = () => {
      const pm = selectedMethod();
      const base = Number(draft.price);
      const disc = appliedCoupon ? Number(appliedCoupon.discount || 0) : 0;
      const afterDisc = Math.max(1, base - disc);
      const fee = Math.round(((afterDisc * Number(pm.feePercent || 0)) / 100) * 100) / 100;
      const total = Math.round((afterDisc + fee) * 100) / 100;

      $("discRow").hidden = disc <= 0;
      $("discVal").textContent = `-${fmt(disc)}`;
      $("feeRow").hidden = fee <= 0;
      $("feeVal").textContent = fmt(fee);
      $("totalVal").textContent = fmt(total);

      const guide = $("payGuide");
      const manualBox = $("manualFields");
      if (pm.provider === "manual") {
        manualBox.hidden = false;
        const pureNum = (String(pm.number || "").match(/01[3-9]\d{8}/) || [pm.number || ""])[0];
        guide.innerHTML = `
          <div>${esc(pm.topText || `${pm.label} থেকে পেমেন্ট করুন:`)}</div>
          <div class="copy-box">
            <span>নম্বর: <b style="color:var(--accent)">${esc(pm.number || "")} (${esc(pm.type)})</b></span>
            ${pureNum ? `<button type="button" class="btn sm line" id="copyPayNum">Copy</button>` : ""}
          </div>
          <div>পরিমাণ: <b>${fmt(total)}</b> · ${esc(pm.instruction || "")}</div>`;
        $("copyPayNum")?.addEventListener("click", () => copyTxt(pureNum, "নম্বর কপি হয়েছে"));
      } else if (pm.provider === "wallet") {
        manualBox.hidden = true;
        guide.innerHTML = sessionUser
          ? `আপনার বর্তমান Wallet ব্যালেন্স: <b style="color:var(--accent)">${fmt(sessionProfile?.wallet_balance || 0)}</b>`
          : `Wallet ব্যবহার করতে আগে <a href="account.html" style="color:var(--accent);font-weight:700">লগইন করুন</a>।`;
      } else {
        manualBox.hidden = true;
        guide.innerHTML = `<b>${esc(pm.label)}</b> — Place Order ক্লিক করলে আপনাকে নিরাপদ পেমেন্ট পেজে নিয়ে যাওয়া হবে। পরিমাণ: <b>${fmt(total)}</b>`;
      }
      return { pm, total };
    };

    main.querySelectorAll("input[name=pm]").forEach((r) => r.addEventListener("change", recalc));
    recalc();

    $("applyCoupon")?.addEventListener("click", async () => {
      const code = $("c-code").value.trim().toUpperCase();
      const msgEl = $("couponMsg");
      if (!code) { appliedCoupon = null; msgEl.textContent = ""; recalc(); return; }
      if (Backend.isConfigured()) {
        const client = await Backend.getClient();
        const { data } = await client.rpc("preview_coupon", {
          p_code: code,
          p_package_id: draft.packageId,
          p_phone: Sec.normalizePhone($("o-phone").value),
        });
        if (data?.ok) {
          appliedCoupon = { code: data.code, discount: Number(data.discount) };
          msgEl.style.color = "var(--success)";
          msgEl.textContent = `✅ ${data.message} (-${fmt(data.discount)})`;
        } else {
          appliedCoupon = null;
          msgEl.style.color = "var(--danger)";
          msgEl.textContent = `❌ ${data?.message || "কুপনটি কার্যকর নয়।"}`;
        }
      } else {
        // Preview fallback sample coupon
        const previewCoupons = {
          WELCOME5: { type: "percent", value: 5, minOrder: 100, maxDiscount: 100, active: true },
          SAVE50: { type: "fixed", value: 50, minOrder: 500, maxDiscount: 50, active: true },
        };
        const res = Sec.computeCouponPreview(previewCoupons[code], draft.price);
        if (res.ok) {
          appliedCoupon = { code, discount: res.discount };
          msgEl.style.color = "var(--success)";
          msgEl.textContent = `✅ ${res.message} (Preview)`;
        } else {
          appliedCoupon = null;
          msgEl.style.color = "var(--danger)";
          msgEl.textContent = `❌ ${res.message}`;
        }
      }
      recalc();
    });

    $("placeBtn")?.addEventListener("click", async () => {
      const { pm, total } = recalc();
      const customerName = $("o-name").value.trim();
      const customerPhone = Sec.normalizePhone($("o-phone").value);
      const customerEmail = $("o-email").value.trim().toLowerCase();
      const trxId = Sec.sanitizeTrxId($("o-trx").value);
      const payerNumber = Sec.normalizePhone($("o-payer").value);

      if (customerName.length < 2) { $("o-name").focus(); return window.toast("⚠ আপনার সঠিক নাম লিখুন"); }
      if (!Sec.isValidBdPhone(customerPhone)) { $("o-phone").focus(); return window.toast("⚠ সঠিক ফোন নম্বর দিন (01XXXXXXXXX)"); }
      if ((checkoutRules.requireEmail !== false || customerEmail) && !Sec.isValidEmail(customerEmail)) {
        $("o-email").focus();
        return window.toast("⚠ সঠিক ইমেইল ঠিকানা দিন");
      }
      if (pm.provider === "manual" && !Sec.isValidTrxId(trxId)) {
        $("o-trx").focus();
        return window.toast("⚠ সঠিক TrxID দিন (কমপক্ষে ৬ অক্ষর)");
      }
      if (pm.provider === "wallet" && !sessionUser) {
        return window.toast("⚠ Wallet ব্যবহার করতে আগে Login করুন");
      }
      if (total < Number(checkoutRules.minOrder || 1) || total > Number(checkoutRules.maxOrder || 500000)) {
        return window.toast(`⚠ অর্ডার অ্যামাউন্ট ${fmt(checkoutRules.minOrder)} – ${fmt(checkoutRules.maxOrder)} এর মধ্যে হতে হবে`);
      }

      const btn = $("placeBtn");
      btn.disabled = true;
      btn.textContent = "সার্ভারে যাচাই ও অর্ডার প্লেস হচ্ছে...";

      let orderRes = null;
      if (Backend.isConfigured()) {
        orderRes = await Backend.invokeEdgeFunction("place-order", {
          gameSlug: draft.gameSlug,
          packageId: draft.packageId,
          playerId: draft.playerId,
          serverId: draft.serverId,
          customerName,
          customerPhone,
          customerEmail,
          paymentMethod: pm.id,
          trxId: pm.provider === "manual" ? trxId : "",
          payerNumber,
          couponCode: appliedCoupon ? appliedCoupon.code : "",
          idempotencyKey: idemKey,
        });

        if (!orderRes.ok) {
          btn.disabled = false;
          btn.textContent = "Confirm & Place Order";
          return window.toast(`❌ ${orderRes.message || "অর্ডার সম্পন্ন করা যায়নি"}`);
        }

        // Redirect for automated gateways (UddoktaPay / SSLCommerz)
        if (pm.provider === "uddoktapay" || pm.provider === "sslcommerz") {
          btn.textContent = "পেমেন্ট গেটওয়েতে নিয়ে যাওয়া হচ্ছে...";
          const payRes = await Backend.invokeEdgeFunction("create-payment", {
            orderId: orderRes.orderId,
            orderCode: orderRes.orderCode,
          });
          if (payRes.ok && payRes.paymentUrl && /^https?:\/\//i.test(payRes.paymentUrl)) {
            saveLocalOrder({ orderCode: orderRes.orderCode, gameTitle: draft.gameTitle, packageName: draft.packageName, totalAmount: orderRes.totalAmount, time: Date.now() });
            sessionStorage.removeItem("ixp_draft");
            location.href = payRes.paymentUrl;
            return;
          }
          window.toast(`⚠ ${payRes.message || "পেমেন্ট গেটওয়ে সংযোগ হয়নি — ট্র্যাক পেজ থেকে চেক করুন"}`);
        }
      } else {
        // Safe Preview Mode (never fakes a paid live order!)
        const code = "DEMO" + Date.now().toString(36).toUpperCase().slice(-6);
        orderRes = {
          ok: true,
          demo: true,
          orderCode: code,
          totalAmount: total,
          paymentStatus: "verifying",
          status: "pending",
          gameTitle: draft.gameTitle,
          packageName: draft.packageName,
        };
      }

      saveLocalOrder({
        orderCode: orderRes.orderCode,
        gameTitle: draft.gameTitle,
        packageName: draft.packageName,
        totalAmount: orderRes.totalAmount || total,
        time: Date.now(),
      });
      sessionStorage.removeItem("ixp_draft");

      const waMsg = `অর্ডার ${orderRes.orderCode}\n${draft.gameTitle} - ${draft.packageName}\n${fmt(orderRes.totalAmount || total)}\n${draft.idLabel}: ${draft.playerId}${draft.serverId ? ` (${draft.serverId})` : ""}\n${trxId ? `TrxID: ${trxId}` : ""}`;
      main.innerHTML = `
        <div class="wrap">
          <div class="card done">
            <div class="ok">✓</div>
            <h1>${orderRes.demo ? "Demo Order Created!" : "অর্ডার প্লেস সম্পন্ন হয়েছে!"}</h1>
            <p style="color:var(--muted);margin-top:8px">
              ${orderRes.demo
                ? "এটি Preview Mode ডেমো অর্ডার। রিয়েল অর্ডার ও অটো-নোটিফিকেশন চালু করতে Supabase কানেক্ট করুন।"
                : orderRes.autoVerified
                  ? "আপনার পেমেন্ট স্বয়ংক্রিয়ভাবে নিশ্চিত হয়েছে! অর্ডার প্রসেসিং শুরু হয়েছে।"
                  : "আপনার অর্ডার জমা হয়েছে। পেমেন্ট ভেরিফাই হলেই ইমেইল/ট্র্যাকিংয়ে আপডেট পাবেন।"}
            </p>
            <div class="oid">
              <span>${esc(orderRes.orderCode)}</span>
              <button type="button" class="btn sm line" id="copyOid">Copy</button>
            </div>
            <p>${esc(draft.gameTitle)} — ${esc(draft.packageName)} · <b style="color:var(--accent)">${fmt(orderRes.totalAmount || total)}</b></p>
            <p style="margin-top:8px">Status: <span class="st ${esc(orderRes.status)}">${esc(orderRes.status)}</span></p>
            <div class="row2">
              <a class="btn pill" href="track.html?id=${encodeURIComponent(orderRes.orderCode)}">Order Track করুন</a>
              <a class="btn line pill" href="${esc(safeUrl(Sec.waUrl(brand.whatsapp, waMsg)))}" target="_blank" rel="noopener noreferrer">WhatsApp-এ জানান</a>
            </div>
          </div>
        </div>`;
      $("copyOid")?.addEventListener("click", () => copyTxt(orderRes.orderCode, "Order ID কপি হয়েছে"));
    });
  }

  function renderTrack() {
    const main = $("main");
    if (!main) return;
    const brand = store.settings.branding || {};
    document.title = `Track Order | ${brand.siteName || "InstantXP"}`;
    const params = new URLSearchParams(location.search);
    const initId = params.get("id") || params.get("order") || "";
    const payState = params.get("payment") || "";
    const localList = getLocalOrders();

    main.innerHTML = `
      <div class="wrap">
        <div class="crumb"><a href="index.html">Home</a> / Track Order</div>
        ${payState === "success" ? `<div class="sum ok" style="margin-bottom:14px">✅ পেমেন্ট সাবমিট হয়েছে! নিচে Order ID ও ফোন/ইমেইল দিয়ে লাইভ স্ট্যাটাস দেখুন।</div>` : ""}
        ${payState === "cancelled" ? `<div class="sum err" style="margin-bottom:14px">⚠ পেমেন্ট বাতিল হয়েছে। আবার চেষ্টা করুন অথবা সাপোর্টে যোগাযোগ করুন।</div>` : ""}
        <div class="card">
          <h3><b class="step">📦</b>অর্ডার স্ট্যাটাস দেখুন</h3>
          <div class="trk">
            <input id="t-id" placeholder="Order ID (যেমন: IXP...)" value="${esc(initId)}">
            <input id="t-contact" placeholder="অর্ডারের ফোন নম্বর বা ইমেইল" value="${esc(sessionProfile?.phone || sessionUser?.email || "")}">
            <button type="button" class="btn pill" id="t-go">Check</button>
          </div>
          <p style="font-size:.78rem;color:var(--muted);margin-top:8px">🔒 নিরাপত্তার জন্য Order ID-এর সাথে অর্ডারের ফোন নম্বর অথবা ইমেইল মিলিয়ে যাচাই করা হয়।</p>
          <div id="t-res"></div>
        </div>

        <div class="card" style="margin-top:20px">
          <h3>এই ডিভাইস থেকে করা অর্ডার</h3>
          ${localList.length ? localList.map((o) => `
            <div class="ol">
              <div>
                <b>${esc(o.orderCode)}</b>
                <br><small style="color:var(--muted)">${esc(o.gameTitle)} — ${esc(o.packageName)} · ${fmt(o.totalAmount)}</small>
              </div>
              <button type="button" class="btn sm line" data-fill-id="${esc(o.orderCode)}">Select</button>
            </div>`).join("") : `<p style="color:var(--muted)">এখনো কোনো অর্ডার নেই। <a href="account.html" style="color:var(--accent)">Login করলে</a> সব ডিভাইসের অর্ডার একসাথে দেখতে পারবেন।</p>`}
        </div>
      </div>`;

    const doCheck = async () => {
      const code = $("t-id").value.trim().toUpperCase();
      const contact = $("t-contact").value.trim();
      const out = $("t-res");
      if (!code) return window.toast("⚠ Order ID লিখুন");
      if (!Backend.isConfigured()) {
        out.innerHTML = `<div class="sum">Preview Mode — লাইভ ট্র্যাকিং চালু করতে Supabase কানেক্ট করুন।</div>`;
        return;
      }
      out.innerHTML = `<div class="sum">⏳ স্ট্যাটাস চেক করা হচ্ছে...</div>`;
      try {
        const client = await Backend.getClient();
        const { data, error } = await client.rpc("track_order", { p_order_code: code, p_contact: contact });
        if (error) {
          out.innerHTML = `<div class="sum err">⚠ স্ট্যাটাস আনতে সমস্যা হয়েছে।</div>`;
          return;
        }
        if (data?.found) {
          out.innerHTML = `
            <div class="sum ok">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
                <b style="font-size:1.05rem">${esc(data.orderCode)}</b>
                <span class="st ${esc(data.status)}">${esc(data.status)}</span>
              </div>
              <div style="margin-top:8px">${esc(data.game)} — ${esc(data.pkg)} · <b>${fmt(data.totalAmount)}</b></div>
              <div style="font-size:.82rem;color:var(--muted);margin-top:4px">Payment: ${esc(data.paymentMethod)} (${esc(data.paymentStatus)}) · ${esc(Sec.formatDate(data.createdAt))}</div>
              ${data.note ? `<div style="margin-top:8px;color:var(--accent)"><b>Note:</b> ${esc(data.note)}</div>` : ""}
            </div>`;
        } else {
          out.innerHTML = `<div class="sum ${data?.needsVerification ? "" : "err"}">⚠ ${esc(data?.message || "অর্ডার পাওয়া যায়নি।")}</div>`;
        }
      } catch {
        out.innerHTML = `<div class="sum err">⚠ নেটওয়ার্ক সমস্যা, আবার চেষ্টা করুন।</div>`;
      }
    };

    $("t-go")?.addEventListener("click", doCheck);
    main.querySelectorAll("[data-fill-id]").forEach((b) => {
      b.addEventListener("click", () => { $("t-id").value = b.dataset.fillId; $("t-contact").focus(); });
    });
    if (initId && $("t-contact").value.trim()) doCheck();
  }

  async function renderAccount() {
    const main = $("main");
    if (!main) return;
    const brand = store.settings.branding || {};
    document.title = `My Account | ${brand.siteName || "InstantXP"}`;

    if (!Backend.isConfigured()) {
      main.innerHTML = `
        <div class="wrap">
          <div class="auth-wrap card" style="text-align:center">
            <div style="font-size:2.6rem;margin-bottom:8px">🔐</div>
            <h1>Customer Login &amp; Wallet</h1>
            <p style="color:var(--muted);margin-top:10px">লগইন (Google + Email/Password), সব ডিভাইসে সিঙ্ক হওয়া Order History এবং Wallet সিস্টেম কোডে প্রস্তুত আছে।</p>
            <div class="sum" style="text-align:left;font-size:.85rem">
              চালু করতে ফ্রি Supabase প্রজেক্ট খুলে (কার্ড লাগে না) <code>config.js</code>-এ <code>supabaseUrl</code> এবং <code>supabaseAnonKey</code> বসিয়ে দিন। বিস্তারিত: <b>DEPLOY-GUIDE-BN.md</b>।
            </div>
            <a class="btn pill full" href="index.html">হোম পেজে ফিরুন</a>
          </div>
        </div>`;
      return;
    }

    const client = await Backend.getClient();
    if (!sessionUser) {
      let mode = "login";
      const drawAuth = () => {
        main.innerHTML = `
          <div class="wrap">
            <div class="auth-wrap card">
              <div style="text-align:center;margin-bottom:16px">
                <div style="font-size:2.2rem">👤</div>
                <h1>${mode === "login" ? "লগইন করুন" : "নতুন অ্যাকাউন্ট খুলুন"}</h1>
                <p style="color:var(--muted);font-size:.85rem">সব অর্ডার ট্র্যাক ও Wallet সুবিধা পেতে সাইন ইন করুন।</p>
              </div>
              <div class="tab-bar">
                <button type="button" class="${mode === "login" ? "on" : ""}" id="tabLogin">Login</button>
                <button type="button" class="${mode === "signup" ? "on" : ""}" id="tabSignup">Sign Up</button>
              </div>
              <form id="authForm">
                ${mode === "signup" ? `
                  <label for="au-name">আপনার নাম</label><input id="au-name" required placeholder="পূর্ণ নাম">
                  <label for="au-phone">ফোন নম্বর</label><input id="au-phone" required placeholder="01XXXXXXXXX" inputmode="numeric">` : ""}
                <label for="au-email">ইমেইল</label><input id="au-email" type="email" required autocomplete="email" placeholder="you@example.com">
                <label for="au-pass">পাসওয়ার্ড</label><input id="au-pass" type="password" required minlength="6" autocomplete="${mode === "login" ? "current-password" : "new-password"}" placeholder="কমপক্ষে ৬ অক্ষর">
                <div id="auErr" style="color:var(--danger);font-size:.82rem;margin-top:8px"></div>
                <button type="submit" class="btn full pill" id="auSubmit">${mode === "login" ? "Sign In" : "Create Account"}</button>
              </form>
              <div style="text-align:center;margin:14px 0;color:var(--muted);font-size:.82rem">— অথবা —</div>
              <button type="button" class="btn line full pill" id="googleBtn">🌐 Continue with Google</button>
              ${mode === "login" ? `<button type="button" id="resetBtn" style="display:block;margin:12px auto 0;background:none;border:0;color:var(--accent);cursor:pointer;font-size:.82rem">পাসওয়ার্ড ভুলে গেছেন?</button>` : ""}
            </div>
          </div>`;

        $("tabLogin").onclick = () => { mode = "login"; drawAuth(); };
        $("tabSignup").onclick = () => { mode = "signup"; drawAuth(); };
        $("googleBtn").onclick = async () => {
          const { error } = await client.auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo: location.href },
          });
          if (error) window.toast(`❌ ${error.message}`);
        };
        $("resetBtn")?.addEventListener("click", async () => {
          const email = $("au-email").value.trim();
          if (!Sec.isValidEmail(email)) return window.toast("⚠ আগে আপনার ইমেইল লিখুন");
          const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: location.href });
          window.toast(error ? `❌ ${error.message}` : "✅ পাসওয়ার্ড রিসেট লিংক ইমেইলে পাঠানো হয়েছে!");
        });
        $("authForm").addEventListener("submit", async (e) => {
          e.preventDefault();
          const email = $("au-email").value.trim();
          const password = $("au-pass").value;
          const errEl = $("auErr");
          errEl.textContent = "";
          $("auSubmit").disabled = true;
          try {
            if (mode === "login") {
              const { error } = await client.auth.signInWithPassword({ email, password });
              if (error) throw error;
              location.reload();
            } else {
              const fullName = $("au-name").value.trim();
              const phone = Sec.normalizePhone($("au-phone").value);
              if (!Sec.isValidBdPhone(phone)) throw new Error("সঠিক বাংলাদেশি ফোন নম্বর দিন (01XXXXXXXXX)");
              const { error } = await client.auth.signUp({
                email,
                password,
                options: { data: { full_name: fullName, phone } },
              });
              if (error) throw error;
              window.toast("✅ অ্যাকাউন্ট তৈরি হয়েছে! ইমেইল কনফার্ম করুন অথবা লগইন করুন।");
              mode = "login";
              drawAuth();
            }
          } catch (err) {
            errEl.textContent = err.message || "Authentication failed";
            $("auSubmit").disabled = false;
          }
        });
      };
      drawAuth();
      return;
    }

    // Logged-in customer dashboard
    const [{ data: orders }, { data: walletTx }] = await Promise.all([
      client.from("orders").select("order_code, game_title, package_name, total_amount, status, payment_status, payment_method, public_note, created_at").order("created_at", { ascending: false }).limit(50),
      client.from("wallet_transactions").select("amount, tx_type, note, created_at").order("created_at", { ascending: false }).limit(20),
    ]);

    main.innerHTML = `
      <div class="wrap">
        <div class="crumb"><a href="index.html">Home</a> / My Account</div>
        <div class="account-grid">
          <div style="display:flex;flex-direction:column;gap:16px">
            <div class="wallet-card">
              <div style="font-size:.82rem;opacity:.9">My Wallet Balance</div>
              <div class="bal">${fmt(sessionProfile?.wallet_balance || 0)}</div>
              <div style="font-size:.76rem;opacity:.85;margin-top:6px">${esc(sessionUser.email)}</div>
            </div>
            <div class="card">
              <h3>Profile Settings</h3>
              <label for="pf-name">পূর্ণ নাম</label><input id="pf-name" value="${esc(sessionProfile?.full_name || "")}">
              <label for="pf-phone">ফোন নম্বর</label><input id="pf-phone" value="${esc(sessionProfile?.phone || "")}" inputmode="numeric">
              <button type="button" class="btn full pill" id="savePfBtn">Save Profile</button>
              ${sessionProfile?.role === "admin" ? `<a class="btn line full pill" href="admin.html">🛡️ Open Admin Panel</a>` : ""}
              <button type="button" class="btn danger full pill" id="logoutBtn">Log Out</button>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:20px">
            <div class="card">
              <h3>My Orders (${(orders || []).length})</h3>
              ${orders && orders.length ? orders.map((o) => `
                <div class="ol">
                  <div>
                    <b>${esc(o.order_code)} — ${esc(o.game_title)}</b>
                    <br><small style="color:var(--muted)">${esc(o.package_name)} · ${fmt(o.total_amount)} · ${esc(o.payment_method)} (${esc(o.payment_status)}) · ${esc(Sec.formatDate(o.created_at))}</small>
                    ${o.public_note ? `<br><small style="color:var(--accent)">Note: ${esc(o.public_note)}</small>` : ""}
                  </div>
                  <span class="st ${esc(o.status)}">${esc(o.status)}</span>
                </div>`).join("") : `<p style="color:var(--muted)">আপনি এখনো কোনো অর্ডার করেননি। <a href="index.html#games" style="color:var(--accent)">টপ-আপ দেখুন →</a></p>`}
            </div>

            <div class="card">
              <h3>Wallet History</h3>
              ${walletTx && walletTx.length ? walletTx.map((t) => `
                <div class="ol">
                  <div><b>${esc(t.tx_type)}</b><br><small style="color:var(--muted)">${esc(t.note || "")} · ${esc(Sec.formatDate(t.created_at))}</small></div>
                  <b style="color:${Number(t.amount) >= 0 ? "var(--success)" : "var(--danger)"}">${Number(t.amount) >= 0 ? "+" : ""}${fmt(t.amount)}</b>
                </div>`).join("") : `<p style="color:var(--muted)">কোনো ওয়ালেট লেনদেন নেই।</p>`}
            </div>
          </div>
        </div>
      </div>`;

    $("savePfBtn")?.addEventListener("click", async () => {
      const full_name = $("pf-name").value.trim();
      const phone = Sec.normalizePhone($("pf-phone").value);
      const { error } = await client.from("profiles").update({ full_name, phone }).eq("id", sessionUser.id);
      window.toast(error ? `❌ ${error.message}` : "✅ প্রোফাইল আপডেট হয়েছে!");
    });
    $("logoutBtn")?.addEventListener("click", async () => {
      await client.auth.signOut();
      location.href = "index.html";
    });
  }

  function renderInfo() {
    const main = $("main");
    if (!main) return;
    const key = B.info;
    const info = (store.pages && store.pages[key]) || (window.DEFAULT_INFO_PAGES && window.DEFAULT_INFO_PAGES[key]);
    if (!info) {
      main.innerHTML = `<div class="wrap"><div class="info card"><h1>পেজ পাওয়া যায়নি</h1></div></div>`;
      return;
    }
    const brand = store.settings.branding || {};
    document.title = `${info.title} | ${brand.siteName || "InstantXP"}`;
    main.innerHTML = `<div class="wrap"><div class="crumb"><a href="index.html">Home</a> / ${esc(info.title)}</div><div class="info card"><h1>${esc(info.title)}</h1><p>${esc(info.content || "")}</p></div></div>`;
  }

  function renderCurrentPage() {
    applyTheme();
    renderChrome();
    if (checkMaintenance()) return;
    if (B.page === "home") renderHome();
    else if (B.page === "cat") renderCategory();
    else if (B.page === "order") renderOrder();
    else if (B.page === "track") renderTrack();
    else if (B.page === "account") renderAccount();
    else if (B.info) renderInfo();
  }

  // 1) Instant first paint (ZERO blank white screen!)
  renderCurrentPage();

  // 2) Live background refresh from Supabase (auth + catalog + theme + pages)
  if (Backend && Backend.isConfigured()) {
    try {
      const client = await Backend.getClient();
      if (client) {
        const [{ data: liveStore }, userBundle] = await Promise.all([
          client.rpc("get_public_store"),
          Backend.getCurrentSessionUser(),
        ]);
        sessionUser = userBundle.user;
        sessionProfile = userBundle.profile;
        if (liveStore && typeof liveStore === "object") {
          store = mergeStore(defaultStore(), liveStore);
          try { localStorage.setItem(CACHE_KEY, JSON.stringify(liveStore)); } catch {}
        }
        renderCurrentPage();
      }
    } catch {}
  }
})();
