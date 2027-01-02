// =====================================================================
// InstantXP / GameTopUp BD — Public Configuration
// ONLY public values belong here. NEVER put service_role keys,
// payment API keys, Telegram tokens, or admin passwords in this file!
// =====================================================================

window.APP_CONFIG = {
  // Paste your FREE Supabase Project URL & anon/public key after setup (see DEPLOY-GUIDE-BN.md)
  // Leave empty ("") to run instant local preview mode safely!
  supabaseUrl: "https://kfjfjihxxroavdkaznsy.supabase.co",
  supabaseAnonKey: "sb_publishable_XG47AbrCG46-2Zj1qh0r2w_EoMxazWe",

  // Storefront fallback info (overridden live from Supabase Admin Panel once connected)
  site: {
    siteName: "InstantXP",
    tagline: "Fast, Safe & Reliable Game Top-Up BD",
    logoUrl: "images/brand/logo.png",
    whatsapp: "8801XXXXXXXXX",
    phone: "+880 1XXX-XXXXXX",
    email: "support@example.com",
    address: "Dhaka, Bangladesh",
    hours: "সকাল ৮টা – রাত ১২টা",
    facebook: "https://facebook.com/",
    telegram: "https://t.me/",
    group: "https://t.me/",
    youtube: "https://youtube.com/",
    discord: "",
    appLink: "",
    footerTitle: "InstantXP Top-Up BD",
    footerTagline: "Fast, Safe & Reliable Game Top-Up",
    footerNotice: "যেকোনো অর্ডার-সংক্রান্ত সমস্যার জন্য WhatsApp-এ Order ID এবং পেমেন্টের TrxID সহ মেসেজ দিন।",
    footerWarn: "১৮ বছরের নিচে অভিভাবকের অনুমতি ছাড়া অর্ডার করা সম্পূর্ণ নিষিদ্ধ।",
    year: 2026,
    maintenanceMode: false,
    maintenanceMsg: "ওয়েবসাইটে এখন মেইনটেন্যান্স চলছে। কিছুক্ষণের মধ্যেই ফিরে আসছি!",
  },

  notice: {
    enabled: true,
    text: "২–১০ মিনিটে ইনস্ট্যান্ট ডেলিভারি! ১৮ বছরের নিচে অভিভাবকের অনুমতি ছাড়া অর্ডার করবেন না।",
    bg: "#6d28d9",
  },

  popup: {
    enabled: false,
    title: "Welcome Offer!",
    message: "প্রথম অর্ডারে ৫% ছাড় পেতে WELCOME5 কুপন কোড ব্যবহার করুন।",
    couponCode: "WELCOME5",
  },

  theme: {
    preset: "Dark Cyber",
    radius: 16,
    fontFamily: "Hind Siliguri",
    colors: {
      bg: "#090b14",
      bgGlow: "#171c36",
      surface: "#101529",
      card: "#141a32",
      cardHover: "#1c2444",
      primary: "#7c3aed",
      primary2: "#9333ea",
      accent: "#06b6d4",
      text: "#f1f5f9",
      muted: "#94a3b8",
      success: "#10b981",
      warning: "#f59e0b",
      danger: "#ef4444",
    },
  },

  checkout: {
    minOrder: 10,
    maxOrder: 50000,
    requireEmail: true,
    autoUppercaseTrx: true,
    orderNote: "পেমেন্ট ভেরিফাই হলে ২–১০ মিনিটের মধ্যে ডেলিভারি করা হবে। লগইন করে অর্ডার করলে সব ডিভাইস থেকে My Orders দেখতে পারবেন।",
  },
};
