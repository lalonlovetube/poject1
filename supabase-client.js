// Unified Supabase Client Wrapper
// Safely handles unconfigured preview mode (zero crashes, clear banner!)
// Loads @supabase/supabase-js v2 cleanly when supabaseUrl & supabaseAnonKey are set.

(function () {
  const cfg = window.APP_CONFIG || {};
  let clientPromise = null;

  function isConfigured() {
    const url = String(cfg.supabaseUrl || "").trim();
    const key = String(cfg.supabaseAnonKey || "").trim();
    return Boolean(url && key && /^https:\/\/.+\.supabase\.co/i.test(url));
  }

  async function loadSdk() {
    if (window.supabase && typeof window.supabase.createClient === "function") {
      return window.supabase;
    }
    return new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-supabase-sdk="1"]');
      if (existing) {
        existing.addEventListener("load", () => resolve(window.supabase));
        existing.addEventListener("error", () => reject(new Error("Supabase SDK failed to load")));
        return;
      }
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js";
      s.async = true;
      s.dataset.supabaseSdk = "1";
      s.onload = () => resolve(window.supabase);
      s.onerror = () => reject(new Error("Supabase SDK failed to load"));
      document.head.appendChild(s);
    });
  }

  async function getClient() {
    if (!isConfigured()) return null;
    if (!clientPromise) {
      clientPromise = loadSdk()
        .then((sdk) =>
          sdk.createClient(cfg.supabaseUrl.trim(), cfg.supabaseAnonKey.trim(), {
            auth: {
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: true,
            },
          })
        )
        .catch(() => {
          clientPromise = null;
          return null;
        });
    }
    return clientPromise;
  }

  async function invokeEdgeFunction(name, body) {
    const client = await getClient();
    if (!client) {
      return { ok: false, offline: true, message: "Backend এখনো কানেক্ট করা হয়নি।" };
    }
    const { data, error } = await client.functions.invoke(name, { body });
    if (error) {
      let msg = error.message || "Request failed";
      try {
        if (error.context && typeof error.context.json === "function") {
          const parsed = await error.context.json();
          if (parsed && parsed.message) msg = parsed.message;
        }
      } catch {}
      return { ok: false, message: msg };
    }
    return data || { ok: false, message: "Empty response" };
  }

  async function getCurrentSessionUser() {
    const client = await getClient();
    if (!client) return { user: null, profile: null };
    const { data } = await client.auth.getUser();
    const user = data?.user || null;
    if (!user) return { user: null, profile: null };
    const { data: profile } = await client
      .from("profiles")
      .select("id, email, full_name, phone, role, wallet_balance, created_at")
      .eq("id", user.id)
      .single();
    return { user, profile: profile || null };
  }

  window.IXPBackend = {
    isConfigured,
    getClient,
    invokeEdgeFunction,
    getCurrentSessionUser,
  };
})();
