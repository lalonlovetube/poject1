// Shared Security, Validation & Formatting Utilities
// Works identically in browser (window.IXPSecurity) and Node.js tests (module.exports)

(function (global) {
  function escHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[ch]);
  }

  function safeUrl(raw, fallback = "#") {
    const val = String(raw ?? "").trim();
    if (!val) return fallback;
    if (val.startsWith("#")) return val;
    // Allow safe relative paths (reject protocol-relative // and backslashes)
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(val)) {
      if (val.startsWith("//") || val.includes("\\")) return fallback;
      return val;
    }
    try {
      const parsed = new URL(val);
      if (["http:", "https:", "mailto:", "tel:"].includes(parsed.protocol)) {
        return val;
      }
      return fallback;
    } catch {
      return fallback;
    }
  }

  function safeColor(raw, fallback = "#7c3aed") {
    const val = String(raw ?? "").trim();
    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(val)) return val;
    return fallback;
  }

  function normalizePhone(raw) {
    let digits = String(raw ?? "").replace(/[^\d]/g, "");
    if (digits.startsWith("880") && digits.length === 13) digits = digits.slice(2);
    return digits;
  }

  function isValidBdPhone(raw) {
    return /^01[3-9]\d{8}$/.test(normalizePhone(raw));
  }

  function isValidEmail(raw) {
    const val = String(raw ?? "").trim();
    return val.length > 4 && val.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
  }

  function isValidTrxId(raw) {
    const val = String(raw ?? "").trim().replace(/\s+/g, "").toUpperCase();
    return /^[A-Z0-9_-]{6,32}$/.test(val);
  }

  function sanitizeTrxId(raw) {
    return String(raw ?? "").trim().replace(/\s+/g, "").toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  }

  function formatBDT(amount) {
    const num = Number(amount);
    if (!Number.isFinite(num)) return "৳0";
    const rounded = Math.round(num * 100) / 100;
    return "৳" + rounded.toLocaleString("en-US", {
      minimumFractionDigits: rounded % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    });
  }

  function formatDate(raw) {
    if (!raw) return "—";
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return String(raw);
    return d.toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function computeDiscountPct(price, oldPrice) {
    const p = Number(price);
    const old = Number(oldPrice);
    if (!Number.isFinite(p) || !Number.isFinite(old) || old <= p || old <= 0) return 0;
    return Math.round(((old - p) / old) * 100);
  }

  function computeProfit(price, cost) {
    const p = Number(price) || 0;
    const c = Number(cost) || 0;
    const profit = Math.round((p - c) * 100) / 100;
    const marginPct = p > 0 ? Math.round((profit / p) * 1000) / 10 : 0;
    return { profit, marginPct };
  }

  function applyBulkPriceAdjustment(price, mode, value, roundTo = 0) {
    const base = Number(price);
    const v = Number(value);
    if (!Number.isFinite(base) || base <= 0 || !Number.isFinite(v)) return base;
    let next = base;
    if (mode === "percent") next = base * (1 + v / 100);
    else if (mode === "fixed") next = base + v;
    else if (mode === "set") next = v;
    if (roundTo > 0) next = Math.round(next / roundTo) * roundTo;
    return Math.max(1, Math.round(next * 100) / 100);
  }

  function computeCouponPreview(coupon, amount) {
    const total = Number(amount) || 0;
    if (!coupon || !coupon.active) {
      return { ok: false, discount: 0, finalPrice: total, message: "কুপন কোডটি সঠিক নয় বা নিষ্ক্রিয়।" };
    }
    if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
      return { ok: false, discount: 0, finalPrice: total, message: "কুপনটির মেয়াদ শেষ হয়ে গেছে।" };
    }
    if (total < Number(coupon.minOrder || 0)) {
      return { ok: false, discount: 0, finalPrice: total, message: `ন্যূনতম ${formatBDT(coupon.minOrder)} অর্ডার করতে হবে।` };
    }
    let discount = coupon.type === "percent"
      ? Math.round(((total * Number(coupon.value || 0)) / 100) * 100) / 100
      : Number(coupon.value || 0);
    if (coupon.maxDiscount && Number(coupon.maxDiscount) > 0) {
      discount = Math.min(discount, Number(coupon.maxDiscount));
    }
    discount = Math.max(0, Math.min(discount, Math.max(0, total - 1)));
    return {
      ok: true,
      discount,
      finalPrice: Math.round((total - discount) * 100) / 100,
      message: `কুপন প্রয়োগ হয়েছে! ছাড়: ${formatBDT(discount)}`,
    };
  }

  function sanitizeFont(raw) {
    const allowed = ["Hind Siliguri", "Poppins", "Inter", "Bitter"];
    return allowed.includes(raw) ? raw : "Hind Siliguri";
  }

  function csvCell(val) {
    let s = String(val ?? "");
    // Prevent spreadsheet formula injection (=, +, -, @, tab, CR)
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  }

  function generateIdempotencyKey() {
    if (global.crypto && typeof global.crypto.randomUUID === "function") {
      return global.crypto.randomUUID();
    }
    return "ixp-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
  }

  function waUrl(phone, text) {
    let clean = String(phone ?? "").replace(/[^\d]/g, "");
    if (clean.startsWith("01") && clean.length === 11) clean = "88" + clean;
    if (!clean) clean = "8801700000000";
    return `https://wa.me/${clean}?text=${encodeURIComponent(String(text || ""))}`;
  }

  const api = {
    escHtml,
    safeUrl,
    safeColor,
    normalizePhone,
    isValidBdPhone,
    isValidEmail,
    isValidTrxId,
    sanitizeTrxId,
    formatBDT,
    formatDate,
    computeDiscountPct,
    computeProfit,
    applyBulkPriceAdjustment,
    computeCouponPreview,
    sanitizeFont,
    csvCell,
    generateIdempotencyKey,
    waUrl,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.IXPSecurity = api;
})(typeof window !== "undefined" ? window : globalThis);
