// =====================================================================
// InstantXP — A-to-Z Pro Admin Panel v2 (Modular & Security-Hardened)
// - ZERO hardcoded backdoor passwords!
// - When Supabase is configured: real Supabase Auth + role==='admin' RLS
// - When Supabase is NOT configured yet: clearly labeled LOCAL DEMO PREVIEW
//   so you can test the entire Price Manager & Admin UI with no card!
// =====================================================================

(async function () {
  const Sec = window.IXPSecurity;
  const Backend = window.IXPBackend;
  const CFG = window.APP_CONFIG || {};
  const esc = Sec.escHtml;
  const fmt = Sec.formatBDT;

  const DEMO_KEY = "ixp_admin_demo_store_v2";
  const isLive = Boolean(Backend && Backend.isConfigured());

  function makeInitialDemoStore() {
    const games = JSON.parse(JSON.stringify(window.DEFAULT_GAMES || []));
    games.forEach((g) => {
      (g.items || []).forEach((it) => {
        it.costPrice = Math.round(Number(it.price || 0) * 0.9 * 100) / 100;
        it.providerName = "";
        it.providerProductCode = it.id;
      });
    });
    return {
      settings: {
        branding: { ...(CFG.site || {}) },
        notice: { ...(CFG.notice || {}) },
        popup: { ...(CFG.popup || {}) },
        theme: { ...(CFG.theme || {}), colors: { ...((CFG.theme && CFG.theme.colors) || {}) } },
        checkout: { ...(CFG.checkout || {}) },
      },
      sections: JSON.parse(JSON.stringify(window.DEFAULT_SECTIONS || [])),
      games,
      banners: JSON.parse(JSON.stringify(window.DEFAULT_BANNERS || [])),
      paymentMethods: JSON.parse(JSON.stringify(window.DEFAULT_PAYMENT_METHODS || [])),
      coupons: [
        { code: "WELCOME5", type: "percent", value: 5, minOrder: 100, maxDiscount: 100, maxUses: 500, perUserLimit: 1, usedCount: 0, expiresAt: "", active: true },
        { code: "SAVE50", type: "fixed", value: 50, minOrder: 500, maxDiscount: 50, maxUses: 200, perUserLimit: 1, usedCount: 0, expiresAt: "", active: true },
      ],
      pages: JSON.parse(JSON.stringify(window.DEFAULT_INFO_PAGES || {})),
    };
  }

  function loadDemoStore() {
    try {
      const raw = JSON.parse(localStorage.getItem(DEMO_KEY) || "null");
      if (raw && Array.isArray(raw.games)) return raw;
    } catch {}
    return makeInitialDemoStore();
  }
  function saveDemoStore() {
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(state.store)); } catch {}
  }

  const state = {
    mode: isLive ? "live" : "setup", // setup | demo | live
    user: null,
    profile: null,
    client: null,
    tab: "prices",
    mobileNav: false,
    busy: false,
    loginError: "",
    // Data
    store: isLive ? makeInitialDemoStore() : loadDemoStore(),
    stats: {},
    orders: [],
    payments: [],
    sellRequests: [],
    users: [],
    auditLogs: [],
    // Filters / Editors
    priceGameFilter: "ALL",
    priceStockFilter: "ALL",
    priceSearch: "",
    bulkGame: "ALL",
    bulkMode: "percent",
    bulkValue: "5",
    bulkRound: "5",
    dirtyPkgIds: new Set(),
    editGameSlug: "free-fire",
    orderFilter: "ALL",
    orderSearch: "",
    activePageKey: "about",
  };

  const NAV = [
    { id: "dashboard", icon: "📊", label: "Dashboard" },
    { id: "prices", icon: "💰", label: "Price Manager" },
    { id: "orders", icon: "🧾", label: "Orders" },
    { id: "payments", icon: "📥", label: "Payments / SMS" },
    { id: "games", icon: "🎮", label: "Games & Packages" },
    { id: "sections", icon: "🗂️", label: "Sections" },
    { id: "sell", icon: "🔄", label: "Sell Requests" },
    { id: "banners", icon: "🖼️", label: "Sliders / Banners" },
    { id: "theme", icon: "🎨", label: "Theme & Colors" },
    { id: "paymethods", icon: "💳", label: "Payment Methods" },
    { id: "coupons", icon: "🏷️", label: "Coupons" },
    { id: "users", icon: "👛", label: "Users & Wallet" },
    { id: "brand", icon: "📢", label: "Brand, Notice & Pages" },
    { id: "audit", icon: "📜", label: "Audit Log & Backup" },
  ];

  // ---------- Toast & Confirm ----------
  let toastTimer = null;
  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
  }
  let confirmFn = null;
  function askConfirm(title, msg, onYes) {
    document.getElementById("confirmTitle").textContent = title;
    document.getElementById("confirmMsg").textContent = msg;
    confirmFn = onYes;
    document.getElementById("confirmModal").classList.remove("hidden");
  }
  document.getElementById("confirmCancel").onclick = () => {
    confirmFn = null;
    document.getElementById("confirmModal").classList.add("hidden");
  };
  document.getElementById("confirmOk").onclick = () => {
    const fn = confirmFn;
    confirmFn = null;
    document.getElementById("confirmModal").classList.add("hidden");
    if (fn) fn();
  };

  function downloadFile(name, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  function allPackagesFlat() {
    const rows = [];
    (state.store.games || []).forEach((g) => {
      (g.items || []).forEach((it) => {
        rows.push({ game: g, pkg: it });
      });
    });
    return rows;
  }

  function addAuditLocal(action, entityType, entityId, oldData, newData) {
    state.auditLogs.unshift({
      created_at: new Date().toISOString(),
      actor_email: state.user?.email || "demo-preview",
      action,
      entity_type: entityType,
      entity_id: entityId,
      old_data: oldData,
      new_data: newData,
    });
    state.auditLogs = state.auditLogs.slice(0, 120);
  }

  // ---------- Live Supabase Load ----------
  async function loadAllLiveData() {
    const c = state.client;
    if (!c) return;
    state.busy = true;
    render();
    try {
      const [
        statsRes, settingsRes, secRes, gamesRes, pkgRes, intRes,
        banRes, pmRes, cpRes, pagesRes, ordRes, payRes, sellRes, profRes, auditRes,
      ] = await Promise.all([
        c.rpc("admin_get_dashboard_stats"),
        c.from("site_settings").select("key, value"),
        c.from("sections").select("*").order("sort_order"),
        c.from("games").select("*").order("sort_order"),
        c.from("packages").select("*").order("sort_order"),
        c.from("package_internal").select("*"),
        c.from("banners").select("*").order("sort_order"),
        c.from("payment_methods").select("*").order("sort_order"),
        c.from("coupons").select("*").order("code"),
        c.from("info_pages").select("*"),
        c.from("orders").select("*").order("created_at", { ascending: false }).limit(200),
        c.from("payments").select("*").order("received_at", { ascending: false }).limit(150),
        c.from("sell_requests").select("*").order("created_at", { ascending: false }).limit(100),
        c.from("profiles").select("id, email, full_name, phone, role, wallet_balance, created_at").order("created_at", { ascending: false }).limit(200),
        c.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(120),
      ]);

      const settings = { branding: {}, notice: {}, popup: {}, theme: { colors: {} }, checkout: {} };
      (settingsRes.data || []).forEach((r) => { settings[r.key] = r.value; });

      const intMap = new Map();
      (intRes.data || []).forEach((r) => intMap.set(r.package_id, r));

      const games = (gamesRes.data || []).map((g) => ({
        slug: g.slug,
        sectionId: g.section_id || "",
        title: g.title,
        type: g.type,
        icon: g.icon,
        logoUrl: g.logo_url,
        desc: g.description,
        idLabel: g.id_label,
        idPlaceholder: g.id_placeholder,
        requiresServerId: Boolean(g.requires_server_id),
        serverIdLabel: g.server_id_label || "",
        sortOrder: g.sort_order,
        active: g.active,
        featured: g.featured,
        items: (pkgRes.data || [])
          .filter((p) => p.game_slug === g.slug)
          .map((p) => {
            const priv = intMap.get(p.id) || {};
            return {
              id: p.id,
              name: p.name,
              price: Number(p.price),
              oldPrice: p.old_price == null ? null : Number(p.old_price),
              badge: p.badge || "",
              note: p.note || "",
              stock: p.stock_status || "in_stock",
              sortOrder: p.sort_order,
              active: p.active,
              costPrice: Number(priv.cost_price || 0),
              providerName: priv.provider_name || "",
              providerProductCode: priv.provider_product_code || p.id,
            };
          }),
      }));

      const pages = {};
      (pagesRes.data || []).forEach((r) => { pages[r.slug] = { title: r.title, content: r.content }; });

      state.store = {
        settings: {
          branding: { ...(CFG.site || {}), ...(settings.branding || {}) },
          notice: { ...(CFG.notice || {}), ...(settings.notice || {}) },
          popup: { ...(CFG.popup || {}), ...(settings.popup || {}) },
          theme: { ...(CFG.theme || {}), ...(settings.theme || {}), colors: { ...((CFG.theme && CFG.theme.colors) || {}), ...((settings.theme && settings.theme.colors) || {}) } },
          checkout: { ...(CFG.checkout || {}), ...(settings.checkout || {}) },
        },
        sections: (secRes.data || []).map((s) => ({ id: s.id, title: s.title, sortOrder: s.sort_order, active: s.active })),
        games,
        banners: (banRes.data || []).map((b) => ({
          id: b.id, tag: b.tag, title: b.title, text: b.subtitle, btnText: b.btn_text,
          linkUrl: b.link_url, imageUrl: b.image_url, grad: b.gradient, sortOrder: b.sort_order, active: b.active,
        })),
        paymentMethods: (pmRes.data || []).map((m) => ({
          id: m.id, label: m.label, number: m.account_number, type: m.account_type,
          provider: m.gateway_provider, feePercent: Number(m.fee_percent || 0),
          topText: m.top_text, instruction: m.instruction, sortOrder: m.sort_order, active: m.active,
        })),
        coupons: (cpRes.data || []).map((cp) => ({
          code: cp.code, type: cp.discount_type, value: Number(cp.discount_value),
          minOrder: Number(cp.min_order), maxDiscount: cp.max_discount == null ? null : Number(cp.max_discount),
          maxUses: cp.max_uses, perUserLimit: cp.per_user_limit, usedCount: cp.used_count,
          expiresAt: cp.expires_at ? cp.expires_at.slice(0, 16) : "", active: cp.active,
        })),
        pages: Object.keys(pages).length ? pages : JSON.parse(JSON.stringify(window.DEFAULT_INFO_PAGES || {})),
      };

      state.stats = statsRes.data || {};
      state.orders = ordRes.data || [];
      state.payments = payRes.data || [];
      state.sellRequests = sellRes.data || [];
      state.users = profRes.data || [];
      state.auditLogs = auditRes.data || [];
      state.dirtyPkgIds.clear();
      if (games.length && !games.find((g) => g.slug === state.editGameSlug)) state.editGameSlug = games[0].slug;
    } catch (e) {
      toast("❌ ডেটা লোড করতে সমস্যা: " + (e.message || "Error"));
    } finally {
      state.busy = false;
      render();
    }
  }

  // ---------- Save Helpers ----------
  async function persistStoreSettings(key, value) {
    if (state.mode === "demo") {
      saveDemoStore();
      addAuditLocal("settings_update", "site_settings", key, null, value);
      toast("✅ Demo-তে সেভ হয়েছে!");
      return;
    }
    const { error } = await state.client.from("site_settings").upsert({ key, value, is_public: true });
    if (error) return toast("❌ " + error.message);
    toast("✅ লাইভ ওয়েবসাইটে সেভ হয়েছে!");
  }

  async function saveDirtyPrices() {
    const ids = [...state.dirtyPkgIds];
    if (!ids.length) return toast("কোনো দাম পরিবর্তন করা হয়নি।");

    const updates = [];
    allPackagesFlat().forEach(({ pkg }) => {
      if (ids.includes(pkg.id)) {
        updates.push({
          id: pkg.id,
          name: pkg.name,
          price: Number(pkg.price),
          oldPrice: pkg.oldPrice == null || pkg.oldPrice === "" ? null : Number(pkg.oldPrice),
          costPrice: Number(pkg.costPrice || 0),
          providerName: pkg.providerName || "",
          providerProductCode: pkg.providerProductCode || pkg.id,
          badge: pkg.badge || "",
          note: pkg.note || "",
          stock: pkg.stock || "in_stock",
          active: pkg.active !== false,
        });
      }
    });

    if (updates.some((u) => !Number.isFinite(u.price) || u.price <= 0)) {
      return toast("⚠ সব প্যাকেজের দাম ০-এর বেশি হতে হবে!");
    }

    if (state.mode === "demo") {
      saveDemoStore();
      addAuditLocal("price_update", "packages", `${updates.length} items`, null, updates.map((u) => ({ id: u.id, price: u.price })));
      state.dirtyPkgIds.clear();
      toast(`✅ ${updates.length}টি প্যাকেজের দাম Demo-তে সেভ হয়েছে!`);
      render();
      return;
    }

    state.busy = true;
    render();
    const { data, error } = await state.client.rpc("admin_bulk_update_prices", { p_updates: updates });
    state.busy = false;
    if (error || !data?.ok) {
      render();
      return toast("❌ সেভ ব্যর্থ: " + (error?.message || "Error"));
    }
    state.dirtyPkgIds.clear();
    toast(`✅ ${data.updated}টি প্যাকেজের দাম লাইভে আপডেট হয়েছে & Audit Log-এ রেকর্ড হয়েছে!`);
    await loadAllLiveData();
  }

  // ---------- Auth / Setup Screens ----------
  function renderSetupOrAuth() {
    const root = document.getElementById("root");
    if (!isLive && state.mode === "setup") {
      root.innerHTML = `
        <div class="auth-screen">
          <div class="card auth-box" style="text-align:center">
            <div style="font-size:2.6rem;margin-bottom:8px">🛡️</div>
            <h1 class="font-logo" style="margin:0;font-size:22px">InstantXP Admin Panel v2</h1>
            <p class="muted" style="margin-top:8px">
              নিরাপত্তার জন্য এখানে কোনো হার্ডকোড করা পাসওয়ার্ড রাখা হয়নি।<br>
              লাইভ করতে ফ্রি <b>Supabase</b> (কার্ড লাগে না) কানেক্ট করুন।
            </p>
            <div style="text-align:left;background:#080c1a;border:1px solid var(--border);border-radius:12px;padding:12px;margin:16px 0;font-size:12px;line-height:1.7">
              <div>১. <b>supabase.com</b>-এ ফ্রি প্রজেক্ট খুলুন (কার্ড লাগে না)।</div>
              <div>২. SQL Editor-এ <code>supabase/migrations/0001_init.sql</code> ও <code>supabase/seed.sql</code> রান করুন।</div>
              <div>৩. <code>config.js</code>-এ <code>supabaseUrl</code> এবং <code>supabaseAnonKey</code> বসান।</div>
              <div>৪. নিজের অ্যাকাউন্ট খুলে role <code>'admin'</code> সেট করুন।</div>
            </div>
            <button type="button" id="enterDemoBtn" class="btn" style="width:100%">🧪 Preview Admin UI (Local Demo Only)</button>
            <a href="index.html" class="btn btn-ghost" style="width:100%;margin-top:8px">← Back to Storefront</a>
          </div>
        </div>`;
      document.getElementById("enterDemoBtn").onclick = () => { state.mode = "demo"; render(); };
      return;
    }

    root.innerHTML = `
      <div class="auth-screen">
        <div class="card auth-box">
          <div style="text-align:center;margin-bottom:18px">
            <div style="font-size:2.4rem">🔐</div>
            <h1 class="font-logo" style="margin:6px 0 4px;font-size:22px">Admin Sign In</h1>
            <p class="muted" style="margin:0">শুধুমাত্র অনুমোদিত <b>admin</b> অ্যাকাউন্ট প্রবেশ করতে পারবে।</p>
          </div>
          <form id="adminLoginForm" class="grid">
            <div><label class="lbl" for="admEmail">Admin Email</label><input id="admEmail" type="email" class="inp" required autocomplete="email" placeholder="admin@example.com" value="${esc(state.loginEmail || "")}"></div>
            <div><label class="lbl" for="admPass">Password</label><input id="admPass" type="password" class="inp" required autocomplete="current-password" placeholder="••••••••"></div>
            <div id="admErr" style="color:#f87171;font-size:12px">${esc(state.loginError)}</div>
            <button type="submit" class="btn" style="width:100%" ${state.busy ? "disabled" : ""}>${state.busy ? "Signing in..." : "Sign In Securely"}</button>
          </form>
          <a href="index.html" class="btn btn-ghost" style="width:100%;margin-top:10px">← Back to Storefront</a>
        </div>
      </div>`;

    document.getElementById("adminLoginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = document.getElementById("admEmail").value.trim();
      const password = document.getElementById("admPass").value;
      if (!email || !password) {
        state.loginError = "ইমেইল এবং পাসওয়ার্ড দুটিই লিখুন।";
        state.loginEmail = email;
        render();
        return;
      }
      state.loginEmail = email;
      state.busy = true;
      state.loginError = "";
      render();
      const { data, error } = await state.client.auth.signInWithPassword({ email, password });
      if (error || !data?.user) {
        state.loginError = error?.message || "Invalid email or password.";
        state.busy = false;
        render();
        return;
      }
      const { data: prof, error: profErr } = await state.client
        .from("profiles")
        .select("id, email, full_name, phone, role, wallet_balance, created_at")
        .eq("id", data.user.id)
        .maybeSingle();
      if (profErr) {
        await state.client.auth.signOut();
        state.loginError = `Profile লোড এরর (${profErr.code || "ERR"}): ${profErr.message}`;
        state.busy = false;
        render();
        return;
      }
      if (!prof) {
        await state.client.auth.signOut();
        state.loginError = `এই অ্যাকাউন্টের profile রো পাওয়া যায়নি (uid: ${data.user.id})।`;
        state.busy = false;
        render();
        return;
      }
      if (prof.role !== "admin") {
        await state.client.auth.signOut();
        state.loginError = `এই অ্যাকাউন্টে Admin অনুমতি নেই! বর্তমান role: "${prof.role}" (${prof.email})`;
        state.busy = false;
        render();
        return;
      }
      state.user = data.user;
      state.profile = prof;
      state.loginEmail = "";
      state.busy = false;
      await loadAllLiveData();
    });
  }

  // ---------- Main Shell ----------
  function render() {
    if (state.mode === "setup" || (state.mode === "live" && (!state.user || state.profile?.role !== "admin"))) {
      return renderSetupOrAuth();
    }

    const pendingOrders = state.orders.filter((o) => ["pending", "processing", "manual_review"].includes(o.status)).length;
    const activeNav = NAV.find((n) => n.id === state.tab) || NAV[0];

    const navHtml = NAV.map((n) => `
      <button type="button" class="nav-item ${state.tab === n.id ? "active" : ""}" data-nav="${n.id}">
        <span>${n.icon} ${esc(n.label)}</span>
        ${n.id === "orders" && pendingOrders ? `<span class="badge-pill">${pendingOrders}</span>` : ""}
        ${n.id === "prices" && state.dirtyPkgIds.size ? `<span class="badge-pill" style="background:var(--warning);color:#0f172a">${state.dirtyPkgIds.size}</span>` : ""}
      </button>`).join("");

    document.getElementById("root").innerHTML = `
      <div class="shell">
        <aside class="sidebar panel">
          <div style="padding:0 6px 14px;border-bottom:1px solid var(--border);margin-bottom:10px">
            <div class="font-logo" style="font-size:16px;font-weight:800">⚡ ${esc(state.store.settings.branding.siteName || "InstantXP")}</div>
            <div style="font-size:10px;font-weight:800;color:${state.mode === "demo" ? "#fbbf24" : "#34d399"};margin-top:2px">
              ${state.mode === "demo" ? "● DEMO PREVIEW (LOCAL ONLY)" : "● LIVE SUPABASE CONNECTED"}
            </div>
          </div>
          <nav style="display:flex;flex-direction:column;gap:3px;flex:1">${navHtml}</nav>
          <a href="index.html" class="btn btn-ghost btn-sm" style="margin-top:10px">🌐 View Storefront</a>
          <button type="button" id="logoutAdmBtn" class="btn btn-danger btn-sm" style="margin-top:6px">${state.mode === "demo" ? "Exit Demo" : "🔒 Sign Out"}</button>
        </aside>

        <div class="main">
          <header class="topbar panel">
            <div class="row">
              <button type="button" class="btn btn-ghost btn-sm mob-btn" id="mobNavBtn">☰</button>
              <div>
                <h1 class="font-logo" style="margin:0;font-size:18px">${activeNav.icon} ${esc(activeNav.label)}</h1>
                <div class="muted" style="font-size:11px">
                  ${state.mode === "demo" ? "Local Demo — পরিবর্তন ব্রাউজারে সেভ হয়; লাইভ করতে config.js সেটআপ করুন" : esc(state.user?.email || "")}
                </div>
              </div>
            </div>
            <div class="row">
              ${state.dirtyPkgIds.size ? `<button type="button" id="topSavePrices" class="btn btn-warn btn-sm">💾 Save ${state.dirtyPkgIds.size} Price Changes</button>` : ""}
              ${state.mode === "live" ? `<button type="button" id="refreshBtn" class="btn btn-ghost btn-sm" ${state.busy ? "disabled" : ""}>🔄 Refresh</button>` : ""}
              <button type="button" id="exportAllBtn" class="btn btn-ghost btn-sm">⬇ Backup JSON</button>
            </div>
          </header>

          ${state.mobileNav ? `<div class="drawer-bg" id="mobBg"><div class="drawer-panel panel">
            <div class="between" style="margin-bottom:12px"><b>Admin Menu</b><button type="button" class="btn btn-ghost btn-sm" id="mobClose">✕</button></div>
            <nav style="display:flex;flex-direction:column;gap:3px">${navHtml}</nav>
          </div></div>` : ""}

          <main class="content" id="tabBody"></main>
        </div>
      </div>`;

    document.querySelectorAll("[data-nav]").forEach((b) => {
      b.onclick = () => { state.tab = b.dataset.nav; state.mobileNav = false; render(); };
    });
    document.getElementById("mobNavBtn")?.addEventListener("click", () => { state.mobileNav = true; render(); });
    document.getElementById("mobClose")?.addEventListener("click", () => { state.mobileNav = false; render(); });
    document.getElementById("mobBg")?.addEventListener("click", (e) => { if (e.target.id === "mobBg") { state.mobileNav = false; render(); } });
    document.getElementById("topSavePrices")?.addEventListener("click", saveDirtyPrices);
    document.getElementById("refreshBtn")?.addEventListener("click", loadAllLiveData);
    document.getElementById("exportAllBtn")?.addEventListener("click", () => {
      downloadFile("instantxp-backup.json", JSON.stringify(state.store, null, 2), "application/json");
      toast("✅ Backup JSON ডাউনলোড হয়েছে!");
    });
    document.getElementById("logoutAdmBtn").onclick = async () => {
      if (state.mode === "live" && state.client) await state.client.auth.signOut();
      state.user = null;
      state.profile = null;
      state.mode = isLive ? "live" : "setup";
      render();
    };

    const body = document.getElementById("tabBody");
    const renderers = {
      dashboard: renderDashboard,
      prices: renderPriceManager,
      orders: renderOrders,
      payments: renderPayments,
      games: renderGames,
      sections: renderSections,
      sell: renderSellRequests,
      banners: renderBanners,
      theme: renderTheme,
      paymethods: renderPayMethods,
      coupons: renderCoupons,
      users: renderUsers,
      brand: renderBrandAndPages,
      audit: renderAuditAndBackup,
    };
    (renderers[state.tab] || renderDashboard)(body);
  }

  // ---------- 1. DASHBOARD ----------
  function renderDashboard(el) {
    const pkgCount = allPackagesFlat().length;
    const rev = state.mode === "live" ? Number(state.stats.revenue || 0) : 0;
    const profit = state.mode === "live" ? Number(state.stats.estimatedProfit || 0) : 0;
    const pend = state.mode === "live" ? Number(state.stats.pendingCount || 0) : 0;
    const comp = state.mode === "live" ? Number(state.stats.completedCount || 0) : 0;
    el.innerHTML = `
      <div class="grid g-4">
        <div class="card p-16"><div class="muted">Completed Revenue</div><div class="stat-num" style="color:#34d399">${fmt(rev)}</div><div class="muted">${comp} completed orders</div></div>
        <div class="card p-16"><div class="muted">Estimated Net Profit</div><div class="stat-num" style="color:#22d3ee">${fmt(profit)}</div><div class="muted">From private cost prices</div></div>
        <div class="card p-16"><div class="muted">Active / Pending Orders</div><div class="stat-num" style="color:#fbbf24">${pend}</div><div class="muted">${state.sellRequests.filter((s) => s.status === "pending").length} sell requests</div></div>
        <div class="card p-16"><div class="muted">Catalog Size</div><div class="stat-num">${state.store.games.length} Games</div><div class="muted">${pkgCount} packages total</div></div>
      </div>

      <div class="card p-16 mt-16">
        <div class="sec-title" style="margin-bottom:10px">Quick Actions</div>
        <div class="grid g-4">
          <button type="button" class="btn btn-ghost" data-go="prices">💰 Bulk Edit Prices</button>
          <button type="button" class="btn btn-ghost" data-go="orders">🧾 Manage Orders</button>
          <button type="button" class="btn btn-ghost" data-go="theme">🎨 Theme &amp; Colors</button>
          <button type="button" class="btn btn-ghost" data-go="coupons">🏷️ Coupons &amp; Offers</button>
        </div>
      </div>

      <div class="grid g-2 mt-16">
        <div class="card p-16">
          <div class="sec-title" style="margin-bottom:10px">System Readiness</div>
          <div class="grid" style="gap:8px;font-size:12.5px">
            <div class="between"><span class="muted">Database / Auth</span><span class="st ${state.mode === "live" ? "st-completed" : "st-pending"}">${state.mode === "live" ? "Connected" : "Demo Mode"}</span></div>
            <div class="between"><span class="muted">Unused SMS Payments</span><b>${state.payments.filter((p) => !p.used).length}</b></div>
            <div class="between"><span class="muted">Registered Users</span><b>${state.users.length}</b></div>
            <div class="between"><span class="muted">Maintenance Mode</span><span class="st ${state.store.settings.branding.maintenanceMode ? "st-pending" : "st-completed"}">${state.store.settings.branding.maintenanceMode ? "ON" : "OFF"}</span></div>
            <div class="between"><span class="muted">Active Coupons</span><b>${state.store.coupons.filter((c) => c.active).length}</b></div>
          </div>
        </div>
        <div class="card p-16">
          <div class="sec-title" style="margin-bottom:10px">Recent Price Changes</div>
          ${state.auditLogs.filter((a) => a.action === "price_update").slice(0, 5).map((a) => `
            <div class="between" style="font-size:12px;padding:6px 0;border-bottom:1px solid var(--border)">
              <span><b>${esc(a.entity_id)}</b> · ${esc(Sec.formatDate(a.created_at))}</span>
              <span class="muted">${a.old_data?.price ? `${fmt(a.old_data.price)} → ` : ""}${a.new_data?.price ? fmt(a.new_data.price) : "Bulk"}</span>
            </div>`).join("") || `<div class="muted">এখনো কোনো প্রাইস পরিবর্তনের লগ নেই।</div>`}
        </div>
      </div>`;
    el.querySelectorAll("[data-go]").forEach((b) => { b.onclick = () => { state.tab = b.dataset.go; render(); }; });
  }

  // ---------- 2. PRICE & PROFIT MANAGER (POWERHOUSE!) ----------
  function renderPriceManager(el) {
    const q = state.priceSearch.trim().toLowerCase();
    const rows = allPackagesFlat().filter(({ game, pkg }) => {
      if (state.priceGameFilter !== "ALL" && game.slug !== state.priceGameFilter) return false;
      if (state.priceStockFilter !== "ALL" && (pkg.stock || "in_stock") !== state.priceStockFilter) return false;
      if (q && !`${game.title} ${pkg.name} ${pkg.id}`.toLowerCase().includes(q)) return false;
      return true;
    });

    el.innerHTML = `
      <div class="card p-16">
        <div class="between">
          <div>
            <div class="sec-title">⚡ Bulk Price Adjuster (এক ক্লিকে সব দাম বদলান)</div>
            <div class="muted">নির্দিষ্ট গেম বা সব গেমের দাম শতকরা (%), ফিক্সড (৳) বা নির্দিষ্ট ভ্যালু দিয়ে আপডেট করুন ও রাউন্ডিং করুন।</div>
          </div>
          <div class="row">
            <button type="button" id="csvExportPrices" class="btn btn-ghost btn-sm">⬇ Export CSV</button>
            <label class="btn btn-ghost btn-sm" style="margin:0;cursor:pointer">⬆ Import CSV<input type="file" id="csvImportPrices" accept=".csv,text/csv" style="display:none"></label>
          </div>
        </div>
        <div class="grid g-4 mt-12">
          <div>
            <label class="lbl">কোন গেম?</label>
            <select id="blkGame" class="inp">
              <option value="ALL" ${state.bulkGame === "ALL" ? "selected" : ""}>All Games (${allPackagesFlat().length} pkgs)</option>
              ${state.store.games.map((g) => `<option value="${esc(g.slug)}" ${state.bulkGame === g.slug ? "selected" : ""}>${esc(g.title)}</option>`).join("")}
            </select>
          </div>
          <div>
            <label class="lbl">পদ্ধতি</label>
            <select id="blkMode" class="inp">
              <option value="percent" ${state.bulkMode === "percent" ? "selected" : ""}>Percentage (% বাড়ান/কমান)</option>
              <option value="fixed" ${state.bulkMode === "fixed" ? "selected" : ""}>Fixed ±৳ (যেমন +10 বা -20)</option>
              <option value="set" ${state.bulkMode === "set" ? "selected" : ""}>Set Exact Price (৳)</option>
            </select>
          </div>
          <div>
            <label class="lbl">মান (কমতে হলে - দিন)</label>
            <input id="blkVal" type="number" step="0.5" class="inp" value="${esc(state.bulkValue)}">
          </div>
          <div>
            <label class="lbl">Round Nearest (৳)</label>
            <div class="row" style="flex-wrap:nowrap">
              <select id="blkRound" class="inp">
                <option value="0" ${state.bulkRound === "0" ? "selected" : ""}>No round</option>
                <option value="5" ${state.bulkRound === "5" ? "selected" : ""}>৳5</option>
                <option value="10" ${state.bulkRound === "10" ? "selected" : ""}>৳10</option>
              </select>
              <button type="button" id="applyBulkBtn" class="btn btn-warn">Apply</button>
            </div>
          </div>
        </div>
      </div>

      <div class="card p-16 mt-12">
        <div class="between" style="margin-bottom:12px">
          <div class="row" style="flex:1">
            <input id="pmSearch" type="search" class="inp" style="max-width:260px" placeholder="গেম বা প্যাকেজ খুঁজুন..." value="${esc(state.priceSearch)}">
            <select id="pmGame" class="inp" style="max-width:190px">
              <option value="ALL">All Games</option>
              ${state.store.games.map((g) => `<option value="${esc(g.slug)}" ${state.priceGameFilter === g.slug ? "selected" : ""}>${esc(g.title)}</option>`).join("")}
            </select>
            <select id="pmStock" class="inp" style="max-width:150px">
              <option value="ALL" ${state.priceStockFilter === "ALL" ? "selected" : ""}>All Stock</option>
              <option value="in_stock" ${state.priceStockFilter === "in_stock" ? "selected" : ""}>In Stock</option>
              <option value="low_stock" ${state.priceStockFilter === "low_stock" ? "selected" : ""}>Low Stock</option>
              <option value="out_of_stock" ${state.priceStockFilter === "out_of_stock" ? "selected" : ""}>Out of Stock</option>
            </select>
          </div>
          <button type="button" id="savePricesBtn" class="btn btn-ok" ${state.dirtyPkgIds.size ? "" : "disabled"}>
            ☁️ Save All Changes (${state.dirtyPkgIds.size})
          </button>
        </div>

        <div class="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>Game / Package</th>
                <th>Selling ৳</th>
                <th>Old/MRP ৳</th>
                <th>Buying Cost ৳</th>
                <th>Profit / Margin</th>
                <th>Badge</th>
                <th>Stock</th>
                <th>Reseller Code</th>
                <th>Active</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(({ game, pkg }) => {
                const { profit, marginPct } = Sec.computeProfit(pkg.price, pkg.costPrice);
                const dirty = state.dirtyPkgIds.has(pkg.id);
                return `
                  <tr class="${dirty ? "dirty-row" : ""}">
                    <td style="min-width:170px">
                      <div style="font-weight:700">${esc(game.icon || "🎮")} ${esc(game.title)}</div>
                      <input class="inp" style="margin-top:4px;padding:5px 8px;font-size:12px" data-pk-name="${esc(pkg.id)}" value="${esc(pkg.name)}">
                    </td>
                    <td>
                      <div class="row" style="flex-wrap:nowrap;gap:4px">
                        <button type="button" class="btn btn-ghost btn-sm" data-pk-step="${esc(pkg.id)}" data-delta="-5">-5</button>
                        <input type="number" min="1" step="0.5" class="inp" style="width:82px;text-align:center;font-weight:700;color:#22d3ee" data-pk-price="${esc(pkg.id)}" value="${esc(pkg.price)}">
                        <button type="button" class="btn btn-ghost btn-sm" data-pk-step="${esc(pkg.id)}" data-delta="5">+5</button>
                      </div>
                    </td>
                    <td><input type="number" min="0" class="inp" style="width:76px;text-align:center" placeholder="—" data-pk-old="${esc(pkg.id)}" value="${pkg.oldPrice == null ? "" : esc(pkg.oldPrice)}"></td>
                    <td><input type="number" min="0" step="0.5" class="inp" style="width:80px;text-align:center" data-pk-cost="${esc(pkg.id)}" value="${esc(pkg.costPrice || 0)}" title="Private admin-only buying cost"></td>
                    <td style="white-space:nowrap">
                      <span class="${profit >= 0 ? "profit-pos" : "profit-neg"}">${fmt(profit)}</span>
                      <div class="muted" style="font-size:11px">${marginPct}% margin</div>
                    </td>
                    <td><input class="inp" style="width:92px" placeholder="HOT" data-pk-badge="${esc(pkg.id)}" value="${esc(pkg.badge || "")}"></td>
                    <td>
                      <select class="inp" style="width:118px" data-pk-stock="${esc(pkg.id)}">
                        <option value="in_stock" ${(pkg.stock || "in_stock") === "in_stock" ? "selected" : ""}>In Stock</option>
                        <option value="low_stock" ${pkg.stock === "low_stock" ? "selected" : ""}>Low Stock</option>
                        <option value="out_of_stock" ${pkg.stock === "out_of_stock" ? "selected" : ""}>Out of Stock</option>
                      </select>
                    </td>
                    <td><input class="inp" style="width:108px;font-family:monospace;font-size:11px" data-pk-code="${esc(pkg.id)}" value="${esc(pkg.providerProductCode || pkg.id)}"></td>
                    <td style="text-align:center"><input type="checkbox" data-pk-act="${esc(pkg.id)}" ${pkg.active !== false ? "checked" : ""}></td>
                  </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>`;

    const findPkg = (id) => allPackagesFlat().find((r) => r.pkg.id === id)?.pkg;
    const markDirty = (id) => { state.dirtyPkgIds.add(id); };

    document.getElementById("blkGame").onchange = (e) => { state.bulkGame = e.target.value; };
    document.getElementById("blkMode").onchange = (e) => { state.bulkMode = e.target.value; };
    document.getElementById("blkVal").oninput = (e) => { state.bulkValue = e.target.value; };
    document.getElementById("blkRound").onchange = (e) => { state.bulkRound = e.target.value; };
    document.getElementById("applyBulkBtn").onclick = () => {
      const mode = document.getElementById("blkMode").value;
      const val = Number(document.getElementById("blkVal").value);
      const roundTo = Number(document.getElementById("blkRound").value || 0);
      const targetSlug = document.getElementById("blkGame").value;
      if (!Number.isFinite(val)) return toast("⚠ সঠিক সংখ্যা দিন");
      const targets = allPackagesFlat().filter(({ game }) => targetSlug === "ALL" || game.slug === targetSlug);
      askConfirm(
        "Bulk Price Update?",
        `${targets.length}টি প্যাকেজের দাম (${mode}: ${val}, round: ৳${roundTo}) আপডেট করা হবে। এরপর 'Save All Changes' চাপলে লাইভে যাবে।`,
        () => {
          targets.forEach(({ pkg }) => {
            pkg.price = Sec.applyBulkPriceAdjustment(pkg.price, mode, val, roundTo);
            markDirty(pkg.id);
          });
          toast(`✅ ${targets.length}টি প্যাকেজ প্রিভিউতে আপডেট হয়েছে! Save চাপুন।`);
          render();
        }
      );
    };

    document.getElementById("pmSearch").oninput = (e) => {
      state.priceSearch = e.target.value;
      renderPriceManager(el);
      const inp = document.getElementById("pmSearch");
      inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
    };
    document.getElementById("pmGame").onchange = (e) => { state.priceGameFilter = e.target.value; renderPriceManager(el); };
    document.getElementById("pmStock").onchange = (e) => { state.priceStockFilter = e.target.value; renderPriceManager(el); };
    document.getElementById("savePricesBtn").onclick = saveDirtyPrices;

    el.querySelectorAll("[data-pk-name]").forEach((i) => i.onchange = (e) => { const p = findPkg(i.dataset.pkName); if (p) { p.name = e.target.value.trim() || p.name; markDirty(p.id); render(); } });
    el.querySelectorAll("[data-pk-price]").forEach((i) => i.onchange = (e) => { const p = findPkg(i.dataset.pkPrice); if (p) { p.price = Math.max(1, Number(e.target.value) || 1); markDirty(p.id); render(); } });
    el.querySelectorAll("[data-pk-old]").forEach((i) => i.onchange = (e) => { const p = findPkg(i.dataset.pkOld); if (p) { p.oldPrice = e.target.value === "" ? null : Math.max(0, Number(e.target.value) || 0); markDirty(p.id); render(); } });
    el.querySelectorAll("[data-pk-cost]").forEach((i) => i.onchange = (e) => { const p = findPkg(i.dataset.pkCost); if (p) { p.costPrice = Math.max(0, Number(e.target.value) || 0); markDirty(p.id); render(); } });
    el.querySelectorAll("[data-pk-badge]").forEach((i) => i.onchange = (e) => { const p = findPkg(i.dataset.pkBadge); if (p) { p.badge = e.target.value.trim(); markDirty(p.id); render(); } });
    el.querySelectorAll("[data-pk-stock]").forEach((i) => i.onchange = (e) => { const p = findPkg(i.dataset.pkStock); if (p) { p.stock = e.target.value; markDirty(p.id); render(); } });
    el.querySelectorAll("[data-pk-code]").forEach((i) => i.onchange = (e) => { const p = findPkg(i.dataset.pkCode); if (p) { p.providerProductCode = e.target.value.trim(); markDirty(p.id); render(); } });
    el.querySelectorAll("[data-pk-act]").forEach((i) => i.onchange = (e) => { const p = findPkg(i.dataset.pkAct); if (p) { p.active = e.target.checked; markDirty(p.id); render(); } });
    el.querySelectorAll("[data-pk-step]").forEach((b) => b.onclick = () => {
      const p = findPkg(b.dataset.pkStep);
      if (p) { p.price = Math.max(1, Number(p.price) + Number(b.dataset.delta)); markDirty(p.id); render(); }
    });

    document.getElementById("csvExportPrices").onclick = () => {
      const header = ["package_id", "game_slug", "name", "price", "old_price", "cost_price", "badge", "stock", "provider_code", "active"];
      const lines = allPackagesFlat().map(({ game, pkg }) =>
        [pkg.id, game.slug, pkg.name, pkg.price, pkg.oldPrice ?? "", pkg.costPrice ?? 0, pkg.badge || "", pkg.stock || "in_stock", pkg.providerProductCode || pkg.id, pkg.active !== false ? "true" : "false"].map(Sec.csvCell).join(",")
      );
      downloadFile("instantxp-prices.csv", [header.join(","), ...lines].join("\n"), "text/csv;charset=utf-8");
      toast("✅ Price CSV এক্সপোর্ট হয়েছে!");
    };

    document.getElementById("csvImportPrices").onchange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || "").trim();
        const lines = text.split(/\r?\n/).slice(1);
        let changed = 0;
        for (const line of lines) {
          const cols = line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.trim().replace(/^"|"$/g, "").replace(/""/g, '"'));
          const pkg = findPkg(cols[0]);
          if (!pkg) continue;
          const nextPrice = Number(cols[3]);
          if (Number.isFinite(nextPrice) && nextPrice > 0) {
            pkg.name = cols[2] || pkg.name;
            pkg.price = nextPrice;
            pkg.oldPrice = cols[4] === "" ? null : Number(cols[4]);
            pkg.costPrice = Math.max(0, Number(cols[5]) || 0);
            pkg.badge = cols[6] || "";
            if (["in_stock", "low_stock", "out_of_stock"].includes(cols[7])) pkg.stock = cols[7];
            pkg.providerProductCode = cols[8] || pkg.providerProductCode;
            pkg.active = cols[9] !== "false";
            markDirty(pkg.id);
            changed++;
          }
        }
        toast(`✅ ${changed}টি প্যাকেজ CSV থেকে লোড হয়েছে — Save All Changes চাপুন!`);
        render();
      };
      reader.readAsText(file);
    };
  }

  // ---------- 3. ORDERS ----------
  function renderOrders(el) {
    const q = state.orderSearch.trim().toLowerCase();
    const list = state.orders.filter((o) => {
      if (state.orderFilter !== "ALL" && o.status !== state.orderFilter) return false;
      if (q && !`${o.order_code} ${o.trx_id || ""} ${o.game_title} ${o.customer_phone} ${o.customer_name} ${o.player_id}`.toLowerCase().includes(q)) return false;
      return true;
    });

    el.innerHTML = `
      <div class="card p-16">
        <div class="between">
          <div class="row" style="flex:1">
            <input id="oSearch" type="search" class="inp" style="max-width:280px" placeholder="Order ID, TrxID, Phone, Player ID..." value="${esc(state.orderSearch)}">
            <select id="oFilt" class="inp" style="max-width:170px">
              ${["ALL", "pending", "processing", "manual_review", "completed", "cancelled", "refunded"].map((s) => `<option value="${s}" ${state.orderFilter === s ? "selected" : ""}>${s}</option>`).join("")}
            </select>
          </div>
          <button type="button" id="ordCsvBtn" class="btn btn-ok btn-sm">⬇ Export CSV</button>
        </div>
      </div>

      <div class="grid mt-12">
        ${list.length ? list.map((o) => `
          <div class="card p-16">
            <div class="between">
              <div>
                <b style="font-size:14px">${esc(o.order_code)} — ${esc(o.game_title)} (${esc(o.package_name)})</b>
                <span style="color:#22d3ee;font-weight:800;margin-left:6px">${fmt(o.total_amount)}</span>
                <div class="muted">${esc(o.customer_name)} · ${esc(o.customer_phone)} · ${esc(o.customer_email || "")} · ${esc(Sec.formatDate(o.created_at))}</div>
                <div class="row mt-12" style="margin-top:8px">
                  <span class="st st-processing">ID: ${esc(o.player_id)}${o.server_id ? ` (${esc(o.server_id)})` : ""}</span>
                  <span class="st st-${esc(o.payment_status)}">${esc(o.payment_method)}: ${esc(o.payment_status)}</span>
                  ${o.trx_id ? `<span class="st" style="background:rgba(255,255,255,0.08);color:#fff">TrxID: ${esc(o.trx_id)}</span>` : ""}
                </div>
              </div>
              <div class="row">
                <span class="st st-${esc(o.status)}">${esc(o.status)}</span>
                ${o.payment_status !== "paid" && o.payment_status !== "refunded" ? `<button type="button" class="btn btn-ok btn-sm" data-verify="${esc(o.id)}">✓ Verify Paid</button>` : ""}
                ${o.user_id && o.payment_status === "paid" ? `<button type="button" class="btn btn-warn btn-sm" data-refund="${esc(o.id)}">↩ Refund Wallet</button>` : ""}
                <button type="button" class="btn btn-ghost btn-sm" data-notify="${esc(o.id)}" data-ev="${esc(o.status === "completed" ? "completed" : "paid")}">📨 Notify</button>
                <button type="button" class="btn btn-danger btn-sm" data-del-ord="${esc(o.id)}">Delete</button>
              </div>
            </div>
            <div class="grid g-3 mt-12">
              <select class="inp" data-ost="${esc(o.id)}">
                ${["pending", "processing", "manual_review", "completed", "cancelled", "refunded"].map((s) => `<option value="${s}" ${o.status === s ? "selected" : ""}>Status: ${s}</option>`).join("")}
              </select>
              <input class="inp" data-opub="${esc(o.id)}" value="${esc(o.public_note || "")}" placeholder="Public note (কাস্টমার দেখবে)">
              <input class="inp" data-oadm="${esc(o.id)}" value="${esc(o.admin_note || "")}" placeholder="Private admin note">
            </div>
          </div>`).join("") : `<div class="card p-20 muted" style="text-align:center">${state.mode === "demo" ? "Demo mode-এ কোনো লাইভ অর্ডার নেই। Supabase কানেক্ট করলে সব অর্ডার এখানে দেখাবে।" : "কোনো অর্ডার পাওয়া যায়নি।"}</div>`}
      </div>`;

    document.getElementById("oSearch").oninput = (e) => {
      state.orderSearch = e.target.value;
      renderOrders(el);
      const inp = document.getElementById("oSearch");
      inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
    };
    document.getElementById("oFilt").onchange = (e) => { state.orderFilter = e.target.value; renderOrders(el); };
    document.getElementById("ordCsvBtn").onclick = () => {
      const header = ["order_code", "date", "game", "package", "total", "player_id", "server_id", "name", "phone", "email", "method", "trx_id", "payment_status", "status", "public_note"];
      const lines = state.orders.map((o) =>
        [o.order_code, o.created_at, o.game_title, o.package_name, o.total_amount, o.player_id, o.server_id, o.customer_name, o.customer_phone, o.customer_email, o.payment_method, o.trx_id, o.payment_status, o.status, o.public_note].map(Sec.csvCell).join(",")
      );
      downloadFile("instantxp-orders.csv", [header.join(","), ...lines].join("\n"), "text/csv;charset=utf-8");
      toast("✅ Orders CSV ডাউনলোড হয়েছে!");
    };

    const updateOrd = async (id, patch) => {
      const o = state.orders.find((x) => x.id === id);
      if (!o || state.mode !== "live") return;
      const { error } = await state.client.rpc("admin_update_order", {
        p_order_id: id,
        p_status: patch.status ?? o.status,
        p_payment_status: patch.payment_status ?? o.payment_status,
        p_public_note: patch.public_note ?? o.public_note,
        p_admin_note: patch.admin_note ?? o.admin_note,
      });
      if (error) return toast("❌ " + error.message);
      toast("✅ অর্ডার আপডেট হয়েছে!");
      if (patch.status === "completed") {
        await Backend.invokeEdgeFunction("notify-order", { orderId: id, event: "completed" });
      }
      await loadAllLiveData();
    };

    el.querySelectorAll("[data-verify]").forEach((b) => b.onclick = () => updateOrd(b.dataset.verify, { payment_status: "paid", status: "processing" }));
    el.querySelectorAll("[data-ost]").forEach((s) => s.onchange = (e) => updateOrd(s.dataset.ost, { status: e.target.value }));
    el.querySelectorAll("[data-opub]").forEach((i) => i.onchange = (e) => updateOrd(i.dataset.opub, { public_note: e.target.value }));
    el.querySelectorAll("[data-oadm]").forEach((i) => i.onchange = (e) => updateOrd(i.dataset.oadm, { admin_note: e.target.value }));
    el.querySelectorAll("[data-refund]").forEach((b) => b.onclick = () => {
      askConfirm("Wallet Refund?", "অর্ডারের পুরো টাকা কাস্টমারের Wallet ব্যালেন্সে ফেরত যাবে।", async () => {
        const { data, error } = await state.client.rpc("admin_refund_to_wallet", { p_order_id: b.dataset.refund, p_note: "Admin refund" });
        if (error || !data?.ok) return toast("❌ " + (data?.message || error?.message || "Error"));
        toast(`✅ ${fmt(data.refundedAmount)} ওয়ালেটে রিফান্ড হয়েছে!`);
        await loadAllLiveData();
      });
    });
    el.querySelectorAll("[data-notify]").forEach((b) => b.onclick = async () => {
      const res = await Backend.invokeEdgeFunction("notify-order", { orderId: b.dataset.notify, event: b.dataset.ev });
      toast(res.ok ? `✅ Telegram: ${res.telegram ? "Sent" : "Skip"}, Email: ${res.email ? "Sent" : "Skip"}` : "❌ " + res.message);
    });
    el.querySelectorAll("[data-del-ord]").forEach((b) => b.onclick = () => {
      askConfirm("Delete Order Permanently?", "এই অর্ডারটি ডেটাবেজ থেকে স্থায়ীভাবে মুছে যাবে (Audit Log-এ কপি থাকবে)।", async () => {
        const { data, error } = await state.client.rpc("admin_delete_order", { p_order_id: b.dataset.delOrd });
        if (error || !data?.ok) return toast("❌ " + (data?.message || error?.message || "Error"));
        toast("✅ অর্ডার ডেটাবেজ থেকে মুছে ফেলা হয়েছে!");
        await loadAllLiveData();
      });
    });
  }

  // ---------- 4. PAYMENTS / SMS ----------
  function renderPayments(el) {
    el.innerHTML = `
      <div class="card p-16">
        <div class="sec-title">Manual Add Verified Payment (Testing / Fallback)</div>
        <form id="addSmsPay" class="grid g-4 mt-12">
          <input id="pyTrx" class="inp" placeholder="TrxID" required>
          <select id="pyProv" class="inp"><option value="bkash">bKash</option><option value="nagad">Nagad</option><option value="rocket">Rocket</option><option value="upay">Upay</option></select>
          <input id="pyAmt" type="number" min="1" class="inp" placeholder="Amount ৳" required>
          <button type="submit" class="btn btn-ok">+ Record Payment</button>
        </form>
      </div>
      <div class="card p-16 mt-12">
        <div class="tbl-wrap">
          <table>
            <thead><tr><th>Time</th><th>TrxID</th><th>Provider / Sender</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>
              ${state.payments.map((p) => `
                <tr>
                  <td>${esc(Sec.formatDate(p.received_at))}</td>
                  <td style="font-family:monospace;font-weight:700">${esc(p.trx_id)}</td>
                  <td>${esc(p.provider)} · ${esc(p.sender)}</td>
                  <td><b>${fmt(p.amount)}</b></td>
                  <td><span class="st ${p.used ? "st-completed" : "st-pending"}">${p.used ? "USED" : "UNUSED"}</span></td>
                </tr>`).join("") || `<tr><td colspan="5" class="muted" style="text-align:center;padding:20px">কোনো রেকর্ডকৃত পেমেন্ট নেই।</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>`;

    document.getElementById("addSmsPay").onsubmit = async (e) => {
      e.preventDefault();
      const trx = Sec.sanitizeTrxId(document.getElementById("pyTrx").value);
      const provider = document.getElementById("pyProv").value;
      const amount = Number(document.getElementById("pyAmt").value);
      if (!Sec.isValidTrxId(trx) || amount <= 0) return toast("⚠ সঠিক TrxID ও Amount দিন");
      if (state.mode === "demo") {
        state.payments.unshift({ trx_id: trx, provider, sender: "ADMIN", amount, used: false, received_at: new Date().toISOString() });
        toast("✅ Demo-তে যোগ হয়েছে!");
        return render();
      }
      const { error } = await state.client.from("payments").insert({ trx_id: trx, provider, sender: "ADMIN", amount, used: false });
      if (error) return toast("❌ " + error.message);
      toast("✅ পেমেন্ট রেকর্ড হয়েছে!");
      await loadAllLiveData();
    };
  }

  // ---------- 5. GAMES & PACKAGES ----------
  function renderGames(el) {
    const g = state.store.games.find((x) => x.slug === state.editGameSlug) || state.store.games[0];
    el.innerHTML = `
      <form id="newGameForm" class="card p-16">
        <div class="sec-title">+ নতুন গেম যোগ করুন</div>
        <div class="grid g-4 mt-12">
          <input id="ngTitle" class="inp" placeholder="Game Name (e.g. eFootball)" required>
          <input id="ngIcon" class="inp" value="🎮" placeholder="Emoji">
          <select id="ngSec" class="inp">${state.store.sections.map((s) => `<option value="${esc(s.id)}">${esc(s.title)}</option>`).join("")}</select>
          <button type="submit" class="btn">+ Add Game</button>
        </div>
      </form>

      ${g ? `
        <div class="card p-16 mt-12">
          <div class="between">
            <select id="pickGame" class="inp" style="max-width:260px;font-weight:700">
              ${state.store.games.map((x) => `<option value="${esc(x.slug)}" ${x.slug === g.slug ? "selected" : ""}>${esc(x.icon)} ${esc(x.title)} ${x.active === false ? "(Hidden)" : ""}</option>`).join("")}
            </select>
            <button type="button" id="delGameBtn" class="btn btn-danger btn-sm">Delete Game</button>
          </div>
          <div class="grid g-3 mt-12">
            <div><label class="lbl">Title</label><input id="gTitle" class="inp" value="${esc(g.title)}"></div>
            <div><label class="lbl">Section (এখান থেকে সরানো যাবে!)</label><select id="gSec" class="inp">${state.store.sections.map((s) => `<option value="${esc(s.id)}" ${g.sectionId === s.id ? "selected" : ""}>${esc(s.title)}</option>`).join("")}</select></div>
            <div><label class="lbl">Logo URL</label><input id="gLogo" class="inp" value="${esc(g.logoUrl || "")}" placeholder="images/games/..."></div>
            <div><label class="lbl">ID Label</label><input id="gIdLbl" class="inp" value="${esc(g.idLabel || "")}"></div>
            <div><label class="lbl">ID Placeholder</label><input id="gIdPh" class="inp" value="${esc(g.idPlaceholder || "")}"></div>
            <div><label class="lbl">Emoji Icon</label><input id="gIcon" class="inp" value="${esc(g.icon || "🎮")}"></div>
          </div>
          <label class="lbl mt-12">Description</label>
          <input id="gDesc" class="inp" value="${esc(g.desc || "")}">
          <div class="between mt-12">
            <div class="row">
              <label style="font-size:12px"><input type="checkbox" id="gAct" ${g.active !== false ? "checked" : ""}> Active</label>
              <label style="font-size:12px"><input type="checkbox" id="gFeat" ${g.featured ? "checked" : ""}> Featured HOT</label>
              <label style="font-size:12px"><input type="checkbox" id="gSrv" ${g.requiresServerId ? "checked" : ""}> Require Zone/Server ID</label>
              <input id="gSrvLbl" class="inp" style="width:170px" placeholder="Zone ID label" value="${esc(g.serverIdLabel || "Zone ID")}">
            </div>
            <button type="button" id="saveGameBtn" class="btn btn-ok">Save Game Info</button>
          </div>
        </div>

        <form id="addPkgForm" class="card p-16 mt-12">
          <div class="sec-title">+ ${esc(g.title)}-এ নতুন প্যাকেজ যোগ করুন</div>
          <div class="grid g-4 mt-12">
            <input id="npName" class="inp" placeholder="e.g. 500 Diamonds" required>
            <input id="npPrice" type="number" min="1" class="inp" placeholder="Selling ৳" required>
            <input id="npCost" type="number" min="0" class="inp" placeholder="Buying Cost ৳">
            <button type="submit" class="btn">+ Add Package</button>
          </div>
        </form>` : ""}`;

    document.getElementById("newGameForm").onsubmit = async (e) => {
      e.preventDefault();
      const title = document.getElementById("ngTitle").value.trim();
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "game-" + Date.now();
      const obj = {
        slug, sectionId: document.getElementById("ngSec").value, title, type: "topup",
        icon: document.getElementById("ngIcon").value.trim() || "🎮", logoUrl: "",
        desc: `${title} instant top-up.`, idLabel: "Player ID", idPlaceholder: "Enter ID",
        requiresServerId: false, serverIdLabel: "", sortOrder: state.store.games.length + 1,
        active: true, featured: false, items: [],
      };
      if (state.mode === "demo") {
        state.store.games.push(obj); state.editGameSlug = slug; saveDemoStore(); toast("✅ গেম যোগ হয়েছে!"); return render();
      }
      const { error } = await state.client.from("games").insert({
        slug, section_id: obj.sectionId, title, type: "topup", icon: obj.icon,
        description: obj.desc, id_label: obj.idLabel, id_placeholder: obj.idPlaceholder, sort_order: obj.sortOrder,
      });
      if (error) return toast("❌ " + error.message);
      state.editGameSlug = slug; toast("✅ গেম লাইভে যোগ হয়েছে!"); await loadAllLiveData();
    };

    if (!g) return;
    document.getElementById("pickGame").onchange = (e) => { state.editGameSlug = e.target.value; render(); };
    document.getElementById("saveGameBtn").onclick = async () => {
      g.title = document.getElementById("gTitle").value.trim() || g.title;
      g.sectionId = document.getElementById("gSec").value;
      g.logoUrl = document.getElementById("gLogo").value.trim();
      g.idLabel = document.getElementById("gIdLbl").value.trim();
      g.idPlaceholder = document.getElementById("gIdPh").value.trim();
      g.icon = document.getElementById("gIcon").value.trim() || "🎮";
      g.desc = document.getElementById("gDesc").value.trim();
      g.active = document.getElementById("gAct").checked;
      g.featured = document.getElementById("gFeat").checked;
      g.requiresServerId = document.getElementById("gSrv").checked;
      g.serverIdLabel = document.getElementById("gSrvLbl").value.trim();
      if (state.mode === "demo") { saveDemoStore(); toast("✅ Demo-তে সেভ হয়েছে!"); return render(); }
      const { error } = await state.client.from("games").update({
        title: g.title, section_id: g.sectionId, logo_url: g.logoUrl, id_label: g.idLabel,
        id_placeholder: g.idPlaceholder, icon: g.icon, description: g.desc, active: g.active,
        featured: g.featured, requires_server_id: g.requiresServerId, server_id_label: g.serverIdLabel,
      }).eq("slug", g.slug);
      if (error) return toast("❌ " + error.message);
      toast("✅ গেম তথ্য লাইভে সেভ হয়েছে!"); await loadAllLiveData();
    };
    document.getElementById("delGameBtn").onclick = () => {
      askConfirm("Delete Game?", `"${g.title}" এবং এর সব প্যাকেজ মুছে যাবে।`, async () => {
        if (state.mode === "demo") {
          state.store.games = state.store.games.filter((x) => x.slug !== g.slug);
          state.editGameSlug = state.store.games[0]?.slug || ""; saveDemoStore(); toast("Deleted"); return render();
        }
        const { error } = await state.client.from("games").delete().eq("slug", g.slug);
        if (error) return toast("❌ " + error.message);
        toast("✅ গেম মুছে ফেলা হয়েছে!"); await loadAllLiveData();
      });
    };
    document.getElementById("addPkgForm").onsubmit = async (e) => {
      e.preventDefault();
      const name = document.getElementById("npName").value.trim();
      const price = Number(document.getElementById("npPrice").value);
      const costPrice = Math.max(0, Number(document.getElementById("npCost").value) || 0);
      const id = `${g.slug.replace(/-/g, "_")}_${Date.now().toString(36)}`;
      if (state.mode === "demo") {
        g.items.push({ id, name, price, oldPrice: null, badge: "", note: "", stock: "in_stock", active: true, costPrice, providerProductCode: id });
        saveDemoStore(); toast("✅ প্যাকেজ যোগ হয়েছে!"); return render();
      }
      const { error } = await state.client.from("packages").insert({
        id, game_slug: g.slug, name, price, sort_order: g.items.length + 1,
      });
      if (error) return toast("❌ " + error.message);
      await state.client.from("package_internal").upsert({ package_id: id, cost_price: costPrice, provider_product_code: id });
      toast("✅ প্যাকেজ লাইভে যোগ হয়েছে!"); await loadAllLiveData();
    };
  }

  // ---------- 6. SECTIONS ----------
  function renderSections(el) {
    el.innerHTML = `
      <form id="addSec" class="card p-16 row">
        <input id="secName" class="inp" style="flex:1" placeholder="নতুন সেকশন (e.g. Gift Cards)" required>
        <button type="submit" class="btn">+ Add Section</button>
      </form>
      <div class="grid mt-12">
        ${state.store.sections.map((s, i) => `
          <div class="card p-16 between">
            <div class="row" style="flex:1">
              <input class="inp" style="max-width:260px;font-weight:700" data-sname="${esc(s.id)}" value="${esc(s.title)}">
              <span class="muted">${state.store.games.filter((g) => g.sectionId === s.id).length} games</span>
            </div>
            <div class="row">
              <label style="font-size:12px"><input type="checkbox" data-sact="${esc(s.id)}" ${s.active !== false ? "checked" : ""}> Visible</label>
              <button type="button" class="btn btn-danger btn-sm" data-sdel="${i}">Delete</button>
            </div>
          </div>`).join("")}
      </div>`;
    document.getElementById("addSec").onsubmit = async (e) => {
      e.preventDefault();
      const title = document.getElementById("secName").value.trim();
      const id = title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "sec-" + Date.now();
      if (state.mode === "demo") { state.store.sections.push({ id, title, sortOrder: state.store.sections.length + 1, active: true }); saveDemoStore(); toast("Added"); return render(); }
      const { error } = await state.client.from("sections").insert({ id, title, sort_order: state.store.sections.length + 1, active: true });
      if (error) return toast("❌ " + error.message);
      toast("✅ সেকশন যোগ হয়েছে!"); await loadAllLiveData();
    };
    el.querySelectorAll("[data-sname]").forEach((inp) => inp.onchange = async (e) => {
      const s = state.store.sections.find((x) => x.id === inp.dataset.sname);
      if (!s) return;
      s.title = e.target.value.trim() || s.title;
      if (state.mode === "demo") { saveDemoStore(); return toast("Saved"); }
      await state.client.from("sections").update({ title: s.title }).eq("id", s.id);
      toast("✅ Saved");
    });
    el.querySelectorAll("[data-sact]").forEach((chk) => chk.onchange = async (e) => {
      const s = state.store.sections.find((x) => x.id === chk.dataset.sact);
      if (!s) return;
      s.active = e.target.checked;
      if (state.mode === "demo") { saveDemoStore(); return toast("Saved"); }
      await state.client.from("sections").update({ active: s.active }).eq("id", s.id);
      toast("✅ Saved");
    });
    el.querySelectorAll("[data-sdel]").forEach((b) => b.onclick = async () => {
      const s = state.store.sections[Number(b.dataset.sdel)];
      if (!s) return;
      if (state.mode === "demo") { state.store.sections.splice(Number(b.dataset.sdel), 1); saveDemoStore(); return render(); }
      await state.client.from("sections").delete().eq("id", s.id);
      await loadAllLiveData();
    });
  }

  // ---------- 7. SELL REQUESTS ----------
  function renderSellRequests(el) {
    el.innerHTML = `<div class="grid">
      ${state.sellRequests.map((r) => `
        <div class="card p-16 between">
          <div>
            <b>${esc(r.ref_code)} — ${esc(r.game_name)}</b> <span style="color:#22d3ee">${fmt(r.expected_price)}</span>
            <div class="muted">${esc(r.condition_platform)} · ${esc(r.seller_name)} (${esc(r.seller_phone)})</div>
          </div>
          <select class="inp" style="max-width:150px" data-sell-st="${esc(r.id)}">
            ${["pending", "reviewing", "accepted", "rejected", "completed"].map((s) => `<option value="${s}" ${r.status === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
        </div>`).join("") || `<div class="card p-20 muted" style="text-align:center">কোনো Sell Request নেই।</div>`}
    </div>`;
    el.querySelectorAll("[data-sell-st]").forEach((s) => s.onchange = async (e) => {
      if (state.mode !== "live") return;
      await state.client.from("sell_requests").update({ status: e.target.value }).eq("id", s.dataset.sellSt);
      toast("✅ Updated!");
    });
  }

  // ---------- 8. BANNERS ----------
  function renderBanners(el) {
    el.innerHTML = `
      <div class="card p-16 between">
        <div class="sec-title">Hero Banners (${state.store.banners.length})</div>
        <button type="button" id="addBan" class="btn btn-sm">+ Add Slide</button>
      </div>
      <div class="grid mt-12">
        ${state.store.banners.map((b, i) => `
          <div class="card p-16 grid g-3">
            <input class="inp" data-bi="${i}" data-k="tag" value="${esc(b.tag || "")}" placeholder="Tag">
            <input class="inp" data-bi="${i}" data-k="title" value="${esc(b.title || "")}" placeholder="Title">
            <input class="inp" data-bi="${i}" data-k="btnText" value="${esc(b.btnText || "")}" placeholder="Button text">
            <input class="inp" data-bi="${i}" data-k="text" value="${esc(b.text || "")}" placeholder="Subtitle">
            <input class="inp" data-bi="${i}" data-k="imageUrl" value="${esc(b.imageUrl || "")}" placeholder="images/banners/...">
            <input class="inp" data-bi="${i}" data-k="linkUrl" value="${esc(b.linkUrl || "#games")}" placeholder="Link URL">
            <label style="font-size:12px"><input type="checkbox" data-bact="${i}" ${b.active !== false ? "checked" : ""}> Active</label>
            <button type="button" class="btn btn-ok btn-sm" data-bsave="${i}">Save</button>
            <button type="button" class="btn btn-danger btn-sm" data-bdel="${i}">Delete</button>
          </div>`).join("")}
      </div>`;

    document.getElementById("addBan").onclick = async () => {
      const nb = { tag: "NEW OFFER", title: "নতুন অফার!", text: "অফার বিস্তারিত লিখুন।", btnText: "দেখুন", linkUrl: "#games", imageUrl: "images/banners/banner-1.jpg", active: true, sortOrder: state.store.banners.length + 1 };
      if (state.mode === "demo") { state.store.banners.push(nb); saveDemoStore(); return render(); }
      await state.client.from("banners").insert({ tag: nb.tag, title: nb.title, subtitle: nb.text, btn_text: nb.btnText, link_url: nb.linkUrl, image_url: nb.imageUrl, active: true, sort_order: nb.sortOrder });
      await loadAllLiveData();
    };
    el.querySelectorAll("[data-bi]").forEach((inp) => inp.onchange = (e) => { state.store.banners[Number(inp.dataset.bi)][inp.dataset.k] = e.target.value; });
    el.querySelectorAll("[data-bact]").forEach((chk) => chk.onchange = (e) => { state.store.banners[Number(chk.dataset.bact)].active = e.target.checked; });
    el.querySelectorAll("[data-bsave]").forEach((btn) => btn.onclick = async () => {
      const b = state.store.banners[Number(btn.dataset.bsave)];
      if (state.mode === "demo") { saveDemoStore(); return toast("✅ Demo-তে সেভ হয়েছে!"); }
      const { error } = await state.client.from("banners").update({ tag: b.tag, title: b.title, subtitle: b.text, btn_text: b.btnText, link_url: b.linkUrl, image_url: b.imageUrl, active: b.active !== false }).eq("id", b.id);
      if (error) return toast("❌ " + error.message);
      toast("✅ ব্যানার লাইভে সেভ হয়েছে!");
    });
    el.querySelectorAll("[data-bdel]").forEach((btn) => btn.onclick = async () => {
      const b = state.store.banners[Number(btn.dataset.bdel)];
      if (state.mode === "demo") { state.store.banners.splice(Number(btn.dataset.bdel), 1); saveDemoStore(); return render(); }
      await state.client.from("banners").delete().eq("id", b.id);
      await loadAllLiveData();
    });
  }

  // ---------- 9. THEME & COLORS ----------
  function renderTheme(el) {
    const th = state.store.settings.theme;
    const c = th.colors;
    const fields = [
      ["bg", "Page Background"], ["bgGlow", "Background Glow"], ["surface", "Header / Footer"],
      ["card", "Card Surface"], ["cardHover", "Card Hover"], ["primary", "Primary Button 1"],
      ["primary2", "Primary Button 2"], ["accent", "Accent / Price"], ["text", "Main Text"],
      ["muted", "Sub Text"], ["success", "Success"], ["warning", "Warning"], ["danger", "Danger"],
    ];
    el.innerHTML = `
      <div class="card p-16">
        <div class="between">
          <div class="sec-title">One-Click Theme Presets (লাইভ সাইটে সরাসরি প্রয়োগ হয়!)</div>
          <button type="button" id="saveThemeBtn" class="btn btn-ok">☁️ Save &amp; Publish Theme</button>
        </div>
        <div class="grid g-3 mt-12">
          ${(window.THEME_PRESETS || []).map((p, i) => `
            <button type="button" class="btn btn-ghost" style="justify-content:flex-start;border-color:${th.preset === p.name ? "#22d3ee" : "var(--border)"}" data-preset="${i}">
              <span style="width:12px;height:12px;border-radius:99px;background:${p.colors.bg};border:1px solid #fff3"></span>
              <span style="width:12px;height:12px;border-radius:99px;background:${p.colors.primary}"></span>
              <span style="width:12px;height:12px;border-radius:99px;background:${p.colors.accent}"></span>
              ${esc(p.name)}
            </button>`).join("")}
        </div>
      </div>
      <div class="card p-16 mt-12" style="background:radial-gradient(circle at top,${Sec.safeColor(c.bgGlow)},${Sec.safeColor(c.bg)});color:${Sec.safeColor(c.text)}">
        <div style="font-size:10px;font-weight:800;color:${Sec.safeColor(c.accent)}">LIVE STOREFRONT PREVIEW</div>
        <div class="between mt-12" style="background:${Sec.safeColor(c.card)};border-radius:${th.radius}px;padding:14px">
          <div><b>🔥 Free Fire — 610 Diamonds</b><div style="font-size:12px;color:${Sec.safeColor(c.muted)}">Instant UID delivery</div></div>
          <b style="color:${Sec.safeColor(c.accent)};font-size:18px">৳450</b>
        </div>
      </div>
      <div class="card p-16 mt-12">
        <div class="grid g-3">
          ${fields.map(([k, lbl]) => `
            <div class="between" style="background:#080c1a;padding:8px 10px;border-radius:10px;border:1px solid var(--border)">
              <div class="row"><input type="color" data-col="${k}" value="${esc(Sec.safeColor(c[k]))}"><span style="font-size:12px">${lbl}</span></div>
              <span class="muted" style="font-family:monospace">${esc(c[k])}</span>
            </div>`).join("")}
        </div>
        <div class="grid g-2 mt-12">
          <div><label class="lbl">Border Radius: ${th.radius}px</label><input id="thRad" type="range" min="0" max="28" value="${th.radius}" style="width:100%"></div>
          <div><label class="lbl">Font Family</label><select id="thFont" class="inp">${["Hind Siliguri", "Poppins", "Inter", "Bitter"].map((f) => `<option ${th.fontFamily === f ? "selected" : ""}>${f}</option>`).join("")}</select></div>
        </div>
      </div>`;

    el.querySelectorAll("[data-preset]").forEach((b) => b.onclick = () => {
      const p = window.THEME_PRESETS[Number(b.dataset.preset)];
      th.preset = p.name;
      th.colors = { ...p.colors };
      renderTheme(el);
    });
    el.querySelectorAll("[data-col]").forEach((i) => i.oninput = (e) => { th.preset = "Custom"; th.colors[i.dataset.col] = e.target.value; renderTheme(el); });
    document.getElementById("thRad").oninput = (e) => { th.radius = Number(e.target.value); renderTheme(el); };
    document.getElementById("thFont").onchange = (e) => { th.fontFamily = e.target.value; };
    document.getElementById("saveThemeBtn").onclick = () => persistStoreSettings("theme", th);
  }

  // ---------- 10. PAYMENT METHODS & CHECKOUT RULES ----------
  function renderPayMethods(el) {
    const ch = state.store.settings.checkout;
    el.innerHTML = `
      <div class="card p-16 between">
        <div class="sec-title">Dynamic Payment Methods</div>
        <button type="button" id="addPm" class="btn btn-sm">+ Add Method</button>
      </div>
      <div class="grid mt-12">
        ${state.store.paymentMethods.map((m, i) => `
          <div class="card p-16 grid g-4">
            <input class="inp" data-pi="${i}" data-k="label" value="${esc(m.label)}" placeholder="Label">
            <input class="inp" data-pi="${i}" data-k="number" value="${esc(m.number || "")}" placeholder="01XXXXXXXXX">
            <select class="inp" data-pi="${i}" data-k="type">${["Personal", "Agent", "Merchant", "Gateway", "Wallet"].map((t) => `<option ${m.type === t ? "selected" : ""}>${t}</option>`).join("")}</select>
            <select class="inp" data-pi="${i}" data-k="provider">${["manual", "uddoktapay", "sslcommerz", "wallet"].map((t) => `<option ${m.provider === t ? "selected" : ""}>${t}</option>`).join("")}</select>
            <input class="inp" type="number" step="0.1" min="0" max="20" data-pi="${i}" data-k="feePercent" value="${esc(m.feePercent || 0)}" placeholder="Fee %">
            <input class="inp" data-pi="${i}" data-k="instruction" value="${esc(m.instruction || "")}" placeholder="Instruction">
            <label style="font-size:12px"><input type="checkbox" data-pact="${i}" ${m.active !== false ? "checked" : ""}> Active</label>
            <button type="button" class="btn btn-ok btn-sm" data-psave="${i}">Save</button>
          </div>`).join("")}
      </div>
      <div class="card p-16 mt-12">
        <div class="sec-title">Checkout Rules</div>
        <div class="grid g-3 mt-12">
          <div><label class="lbl">Min Order (৳)</label><input id="chMin" type="number" class="inp" value="${esc(ch.minOrder ?? 10)}"></div>
          <div><label class="lbl">Max Order (৳)</label><input id="chMax" type="number" class="inp" value="${esc(ch.maxOrder ?? 50000)}"></div>
          <label style="font-size:12.5px;align-self:end"><input id="chEmail" type="checkbox" ${ch.requireEmail !== false ? "checked" : ""}> Require Email</label>
        </div>
        <label class="lbl mt-12">Order Note</label>
        <input id="chNote" class="inp" value="${esc(ch.orderNote || "")}">
        <button type="button" id="saveChBtn" class="btn btn-ok mt-12">Save Checkout Rules</button>
      </div>`;

    document.getElementById("addPm").onclick = async () => {
      const id = "pay-" + Date.now().toString(36);
      const pm = { id, label: "Custom Pay", number: "01XXXXXXXXX", type: "Personal", provider: "manual", feePercent: 0, topText: "Send Money করুন:", instruction: "TrxID নিচে দিন।", active: true };
      if (state.mode === "demo") { state.store.paymentMethods.push(pm); saveDemoStore(); return render(); }
      await state.client.from("payment_methods").insert({ id, label: pm.label, account_number: pm.number, account_type: pm.type, gateway_provider: pm.provider, instruction: pm.instruction, sort_order: state.store.paymentMethods.length + 1 });
      await loadAllLiveData();
    };
    el.querySelectorAll("[data-pi]").forEach((i) => i.onchange = (e) => { state.store.paymentMethods[Number(i.dataset.pi)][i.dataset.k] = i.dataset.k === "feePercent" ? Number(e.target.value) : e.target.value; });
    el.querySelectorAll("[data-pact]").forEach((c) => c.onchange = (e) => { state.store.paymentMethods[Number(c.dataset.pact)].active = e.target.checked; });
    el.querySelectorAll("[data-psave]").forEach((b) => b.onclick = async () => {
      const m = state.store.paymentMethods[Number(b.dataset.psave)];
      if (state.mode === "demo") { saveDemoStore(); return toast("✅ Demo-তে সেভ হয়েছে!"); }
      const { error } = await state.client.from("payment_methods").update({ label: m.label, account_number: m.number, account_type: m.type, gateway_provider: m.provider, fee_percent: m.feePercent || 0, instruction: m.instruction, active: m.active !== false }).eq("id", m.id);
      if (error) return toast("❌ " + error.message);
      toast("✅ Saved!");
    });
    document.getElementById("saveChBtn").onclick = () => {
      ch.minOrder = Number(document.getElementById("chMin").value) || 10;
      ch.maxOrder = Number(document.getElementById("chMax").value) || 50000;
      ch.requireEmail = document.getElementById("chEmail").checked;
      ch.orderNote = document.getElementById("chNote").value.trim();
      persistStoreSettings("checkout", ch);
    };
  }

  // ---------- 11. COUPONS ----------
  function renderCoupons(el) {
    el.innerHTML = `
      <form id="addCp" class="card p-16 grid g-4">
        <input id="cpCode" class="inp" placeholder="CODE (e.g. EID10)" style="text-transform:uppercase" required>
        <select id="cpType" class="inp"><option value="percent">% Discount</option><option value="fixed">৳ Fixed Off</option></select>
        <input id="cpVal" type="number" min="1" class="inp" placeholder="Value" required>
        <input id="cpMin" type="number" min="0" class="inp" placeholder="Min Order ৳" value="100">
        <input id="cpMaxD" type="number" min="1" class="inp" placeholder="Max Discount ৳">
        <input id="cpMaxU" type="number" min="1" class="inp" placeholder="Global Limit">
        <input id="cpExp" type="datetime-local" class="inp">
        <button type="submit" class="btn">+ Add Coupon</button>
      </form>
      <div class="grid mt-12">
        ${state.store.coupons.map((cp, i) => `
          <div class="card p-16 between">
            <div>
              <b style="font-family:monospace;color:#22d3ee;font-size:15px">${esc(cp.code)}</b>
              <span class="muted" style="margin-left:8px">${cp.type === "percent" ? `${cp.value}% OFF` : `${fmt(cp.value)} OFF`} · Min ${fmt(cp.minOrder)} · Used: ${cp.usedCount || 0}${cp.maxUses ? `/${cp.maxUses}` : ""}</span>
            </div>
            <div class="row">
              <label style="font-size:12px"><input type="checkbox" data-cpact="${i}" ${cp.active ? "checked" : ""}> Active</label>
              <button type="button" class="btn btn-danger btn-sm" data-cpdel="${i}">Delete</button>
            </div>
          </div>`).join("")}
      </div>`;

    document.getElementById("addCp").onsubmit = async (e) => {
      e.preventDefault();
      const code = document.getElementById("cpCode").value.trim().toUpperCase();
      const obj = {
        code, type: document.getElementById("cpType").value, value: Number(document.getElementById("cpVal").value),
        minOrder: Number(document.getElementById("cpMin").value) || 0,
        maxDiscount: document.getElementById("cpMaxD").value ? Number(document.getElementById("cpMaxD").value) : null,
        maxUses: document.getElementById("cpMaxU").value ? Number(document.getElementById("cpMaxU").value) : null,
        perUserLimit: 1, usedCount: 0, expiresAt: document.getElementById("cpExp").value || "", active: true,
      };
      if (state.mode === "demo") { state.store.coupons.push(obj); saveDemoStore(); return render(); }
      const { error } = await state.client.from("coupons").insert({
        code: obj.code, discount_type: obj.type, discount_value: obj.value, min_order: obj.minOrder,
        max_discount: obj.maxDiscount, max_uses: obj.maxUses, per_user_limit: 1,
        expires_at: obj.expiresAt ? new Date(obj.expiresAt).toISOString() : null, active: true,
      });
      if (error) return toast("❌ " + error.message);
      toast("✅ কুপন তৈরি হয়েছে!"); await loadAllLiveData();
    };
    el.querySelectorAll("[data-cpact]").forEach((c) => c.onchange = async (e) => {
      const cp = state.store.coupons[Number(c.dataset.cpact)]; cp.active = e.target.checked;
      if (state.mode === "demo") { saveDemoStore(); return toast("Saved"); }
      await state.client.from("coupons").update({ active: cp.active }).eq("code", cp.code);
      toast("✅ Saved");
    });
    el.querySelectorAll("[data-cpdel]").forEach((b) => b.onclick = async () => {
      const cp = state.store.coupons[Number(b.dataset.cpdel)];
      if (state.mode === "demo") { state.store.coupons.splice(Number(b.dataset.cpdel), 1); saveDemoStore(); return render(); }
      await state.client.from("coupons").delete().eq("code", cp.code);
      await loadAllLiveData();
    });
  }

  // ---------- 12. USERS & WALLET ----------
  function renderUsers(el) {
    el.innerHTML = `
      <form id="adjWalletForm" class="card p-16">
        <div class="sec-title">Adjust Customer Wallet Balance (Credit / Debit)</div>
        <div class="grid g-4 mt-12">
          <input id="wlEmail" type="email" class="inp" placeholder="user@example.com" required>
          <input id="wlAmt" type="number" step="1" class="inp" placeholder="+500 বা -100" required>
          <input id="wlNote" class="inp" placeholder="Reason / TrxID note">
          <button type="submit" class="btn btn-ok">Apply Balance</button>
        </div>
      </form>
      <div class="card p-16 mt-12 tbl-wrap">
        <table>
          <thead><tr><th>Email</th><th>Name</th><th>Phone</th><th>Role</th><th>Wallet</th></tr></thead>
          <tbody>
            ${state.users.map((u) => `
              <tr>
                <td>${esc(u.email)}</td><td>${esc(u.full_name || "—")}</td><td>${esc(u.phone || "—")}</td>
                <td><span class="st ${u.role === "admin" ? "st-completed" : "st-processing"}">${esc(u.role)}</span></td>
                <td><b>${fmt(u.wallet_balance || 0)}</b></td>
              </tr>`).join("") || `<tr><td colspan="5" class="muted" style="text-align:center;padding:18px">কোনো নিবন্ধিত ইউজার নেই।</td></tr>`}
          </tbody>
        </table>
      </div>`;
    document.getElementById("adjWalletForm").onsubmit = async (e) => {
      e.preventDefault();
      if (state.mode !== "live") return toast("Demo mode-এ ওয়ালেট অ্যাডজাস্ট করা যায় না।");
      const { data, error } = await state.client.rpc("admin_adjust_wallet", {
        p_email: document.getElementById("wlEmail").value.trim(),
        p_amount: Number(document.getElementById("wlAmt").value),
        p_note: document.getElementById("wlNote").value.trim(),
      });
      if (error || !data?.ok) return toast("❌ " + (data?.message || error?.message || "Error"));
      toast(`✅ নতুন ব্যালেন্স: ${fmt(data.newBalance)}`);
      await loadAllLiveData();
    };
  }

  // ---------- 13. BRAND, NOTICE, POPUP & INFO PAGES ----------
  function renderBrandAndPages(el) {
    const br = state.store.settings.branding;
    const nt = state.store.settings.notice;
    const pp = state.store.settings.popup;
    const pg = state.store.pages[state.activePageKey] || { title: state.activePageKey, content: "" };

    el.innerHTML = `
      <form id="brandSaveForm" class="card p-16">
        <div class="sec-title">Branding, Contacts &amp; Maintenance Mode</div>
        <div class="grid g-3 mt-12">
          <div><label class="lbl">Site Name</label><input id="bName" class="inp" value="${esc(br.siteName || "")}"></div>
          <div><label class="lbl">Logo URL</label><input id="bLogo" class="inp" value="${esc(br.logoUrl || "")}"></div>
          <div><label class="lbl">WhatsApp (8801...)</label><input id="bWa" class="inp" value="${esc(br.whatsapp || "")}"></div>
          <div><label class="lbl">Phone</label><input id="bPh" class="inp" value="${esc(br.phone || "")}"></div>
          <div><label class="lbl">Email</label><input id="bEm" class="inp" value="${esc(br.email || "")}"></div>
          <div><label class="lbl">Address</label><input id="bAd" class="inp" value="${esc(br.address || "")}"></div>
          <div><label class="lbl">Facebook URL</label><input id="bFb" class="inp" value="${esc(br.facebook || "")}"></div>
          <div><label class="lbl">Telegram Channel</label><input id="bTg" class="inp" value="${esc(br.telegram || "")}"></div>
          <div><label class="lbl">Community Group</label><input id="bGrp" class="inp" value="${esc(br.group || "")}"></div>
        </div>
        <div class="grid g-2 mt-12">
          <div><label class="lbl">Notice Text</label><input id="nTxt" class="inp" value="${esc(nt.text || "")}"></div>
          <div class="row" style="align-self:end">
            <label style="font-size:12px"><input id="nEn" type="checkbox" ${nt.enabled !== false ? "checked" : ""}> Show Notice</label>
            <input id="nBg" type="color" value="${esc(Sec.safeColor(nt.bg || "#6d28d9"))}">
            <label style="font-size:12px;color:#fbbf24"><input id="mMode" type="checkbox" ${br.maintenanceMode ? "checked" : ""}> Maintenance Mode</label>
          </div>
        </div>
        <div class="grid g-3 mt-12">
          <label style="font-size:12px;align-self:end"><input id="ppEn" type="checkbox" ${pp.enabled ? "checked" : ""}> Enable Welcome Popup</label>
          <input id="ppTitle" class="inp" placeholder="Popup title" value="${esc(pp.title || "")}">
          <input id="ppCode" class="inp" placeholder="Coupon code" value="${esc(pp.couponCode || "")}">
        </div>
        <input id="ppMsg" class="inp mt-12" placeholder="Popup message" value="${esc(pp.message || "")}">
        <button type="submit" class="btn btn-ok mt-12">☁️ Save Branding, Notice &amp; Popup</button>
      </form>

      <div class="card p-16 mt-12">
        <div class="sec-title">Info Pages Editor (About / Terms / Privacy / Refund)</div>
        <div class="row mt-12">
          ${["about", "terms", "privacy", "refund"].map((k) => `<button type="button" class="btn ${state.activePageKey === k ? "" : "btn-ghost"} btn-sm" data-pk="${k}">${k.toUpperCase()}</button>`).join("")}
        </div>
        <textarea id="pgBody" rows="7" class="inp mt-12">${esc(pg.content || "")}</textarea>
        <button type="button" id="savePgBtn" class="btn btn-ok mt-12">Save ${esc(state.activePageKey.toUpperCase())} Page</button>
      </div>`;

    document.getElementById("brandSaveForm").onsubmit = async (e) => {
      e.preventDefault();
      br.siteName = document.getElementById("bName").value.trim();
      br.logoUrl = document.getElementById("bLogo").value.trim();
      br.whatsapp = document.getElementById("bWa").value.trim();
      br.phone = document.getElementById("bPh").value.trim();
      br.email = document.getElementById("bEm").value.trim();
      br.address = document.getElementById("bAd").value.trim();
      br.facebook = document.getElementById("bFb").value.trim();
      br.telegram = document.getElementById("bTg").value.trim();
      br.group = document.getElementById("bGrp").value.trim();
      br.maintenanceMode = document.getElementById("mMode").checked;
      nt.text = document.getElementById("nTxt").value.trim();
      nt.enabled = document.getElementById("nEn").checked;
      nt.bg = document.getElementById("nBg").value;
      pp.enabled = document.getElementById("ppEn").checked;
      pp.title = document.getElementById("ppTitle").value.trim();
      pp.couponCode = document.getElementById("ppCode").value.trim().toUpperCase();
      pp.message = document.getElementById("ppMsg").value.trim();
      await persistStoreSettings("branding", br);
      await persistStoreSettings("notice", nt);
      await persistStoreSettings("popup", pp);
    };

    el.querySelectorAll("[data-pk]").forEach((b) => b.onclick = () => { state.activePageKey = b.dataset.pk; renderBrandAndPages(el); });
    document.getElementById("savePgBtn").onclick = async () => {
      const content = document.getElementById("pgBody").value;
      if (!state.store.pages[state.activePageKey]) state.store.pages[state.activePageKey] = { title: state.activePageKey, content: "" };
      state.store.pages[state.activePageKey].content = content;
      if (state.mode === "demo") { saveDemoStore(); return toast("✅ Demo-তে সেভ হয়েছে!"); }
      const { error } = await state.client.from("info_pages").upsert({ slug: state.activePageKey, title: state.store.pages[state.activePageKey].title, content });
      if (error) return toast("❌ " + error.message);
      toast("✅ পেজ লাইভে সেভ হয়েছে!");
    };
  }

  // ---------- 14. AUDIT LOG & BACKUP ----------
  function renderAuditAndBackup(el) {
    el.innerHTML = `
      <div class="card p-16 between">
        <div><div class="sec-title">Immutable Audit Log (${state.auditLogs.length})</div><div class="muted">কে কখন দাম, অর্ডার বা ওয়ালেট বদলেছে তার সম্পূর্ণ রেকর্ড।</div></div>
        <button type="button" id="bkBtn" class="btn btn-sm">⬇ Download Full JSON Backup</button>
      </div>
      <div class="card p-16 mt-12 tbl-wrap">
        <table>
          <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
          <tbody>
            ${state.auditLogs.map((a) => `
              <tr>
                <td style="white-space:nowrap">${esc(Sec.formatDate(a.created_at))}</td>
                <td>${esc(a.actor_email || "system")}</td>
                <td><span class="st st-processing">${esc(a.action)}</span></td>
                <td>${esc(a.entity_type)}: ${esc(a.entity_id)}</td>
                <td class="muted" style="max-width:300px;word-break:break-all;font-family:monospace;font-size:11px">${esc(JSON.stringify(a.new_data || a.old_data || {}).slice(0, 140))}</td>
              </tr>`).join("") || `<tr><td colspan="5" class="muted" style="text-align:center;padding:18px">কোনো লগ নেই।</td></tr>`}
          </tbody>
        </table>
      </div>`;
    document.getElementById("bkBtn").onclick = () => downloadFile("instantxp-backup.json", JSON.stringify(state.store, null, 2), "application/json");
  }

  // ---------- Boot ----------
  if (isLive) {
    state.client = await Backend.getClient();
    if (state.client) {
      const { user, profile } = await Backend.getCurrentSessionUser();
      if (user && profile?.role === "admin") {
        state.user = user;
        state.profile = profile;
        await loadAllLiveData();
        return;
      }
    }
  }
  render();
})();
