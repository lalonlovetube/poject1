// Shared security utilities for Supabase Edge Functions

export function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ba = enc.encode(String(a || ""));
  const bb = enc.encode(String(b || ""));
  if (ba.length === 0 || ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) {
    diff |= ba[i] ^ bb[i];
  }
  return diff === 0;
}

export function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    String(value || "").trim()
  );
}

export function sanitizeText(value: unknown, maxLen = 160): string {
  return String(value ?? "").trim().slice(0, maxLen);
}

export function parseBangladeshMfsSms(message: string): {
  amount: number;
  trxId: string;
  provider: string;
} {
  const clean = String(message || "").replace(/,/g, "");
  const lower = clean.toLowerCase();

  let provider = "mfs";
  if (lower.includes("bkash") || /you have received tk/i.test(clean)) provider = "bkash";
  else if (lower.includes("nagad") || /money received/i.test(clean)) provider = "nagad";
  else if (lower.includes("rocket") || lower.includes("dbbl")) provider = "rocket";
  else if (lower.includes("upay")) provider = "upay";

  // Match received payment amounts accurately (reject Cash Out / Send Money outgoing SMS)
  if (/cash out|sent tk|payment to|charged/i.test(clean) && !/received/i.test(clean)) {
    return { amount: 0, trxId: "", provider };
  }

  const amtMatch = clean.match(
    /(?:received\s+(?:tk|bdt)?\s*|amount\s*[:.]?\s*(?:tk|bdt)?\s*|tk\.?\s*|bdt\.?\s*)(\d+(?:\.\d{1,2})?)/i
  );
  const trxMatch = clean.match(
    /(?:trxid|txnid|txn\s*id|transaction\s*id)\s*[:.]?\s*([A-Z0-9]{6,20})/i
  );

  return {
    amount: amtMatch ? Number(amtMatch[1]) : 0,
    trxId: trxMatch ? trxMatch[1].toUpperCase() : "",
    provider,
  };
}

export function getAllowedSiteBaseUrl(): string {
  const raw = (Deno.env.get("SITE_BASE_URL") || "").trim().replace(/\/+$/, "");
  if (raw && /^https?:\/\//i.test(raw)) return raw;
  return "https://lalonlovetube.github.io/projectone";
}

// Very small in-memory sliding-window guard (per isolate) to slow casual abuse
const buckets = new Map<string, number[]>();

export function checkRateLimit(key: string, maxRequests = 20, windowMs = 60_000): boolean {
  const now = Date.now();
  const list = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= maxRequests) {
    buckets.set(key, list);
    return false;
  }
  list.push(now);
  buckets.set(key, list);
  return true;
}
