// Automated Verification Suite for InstantXP v2
// Runs zero-dependency checks using Node.js built-in test & assert modules.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import http from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const Sec = require(path.join(ROOT, "security.js"));

// -------------------- 1. Security Helper Tests --------------------
test("escHtml neutralizes HTML/XSS characters", () => {
  assert.equal(
    Sec.escHtml(`<script>alert("x&'y")</script>`),
    "&lt;script&gt;alert(&quot;x&amp;&#39;y&quot;)&lt;/script&gt;"
  );
});

test("safeUrl blocks dangerous schemes and protocol-relative URLs", () => {
  assert.equal(Sec.safeUrl("javascript:alert(1)"), "#");
  assert.equal(Sec.safeUrl("JAVASCRIPT:alert(1)"), "#");
  assert.equal(Sec.safeUrl("data:text/html,<script>alert(1)</script>"), "#");
  assert.equal(Sec.safeUrl("//evil.com/phish"), "#");
  assert.equal(Sec.safeUrl("https://t.me/instantxp"), "https://t.me/instantxp");
  assert.equal(Sec.safeUrl("free-fire.html"), "free-fire.html");
  assert.equal(Sec.safeUrl("images/banners/banner-3.svg"), "images/banners/banner-3.svg");
  assert.equal(Sec.safeUrl("#games"), "#games");
});

test("safeColor accepts valid hex only", () => {
  assert.equal(Sec.safeColor("#7c3aed"), "#7c3aed");
  assert.equal(Sec.safeColor("#fff"), "#fff");
  assert.equal(Sec.safeColor("red; background:url(javascript:alert(1))", "#000000"), "#000000");
});

test("BD phone, email, and TrxID validators work strictly", () => {
  assert.equal(Sec.isValidBdPhone("01712345678"), true);
  assert.equal(Sec.isValidBdPhone("+8801812345678"), true);
  assert.equal(Sec.isValidBdPhone("01212345678"), false);
  assert.equal(Sec.isValidBdPhone("12345"), false);
  assert.equal(Sec.isValidEmail("user@example.com"), true);
  assert.equal(Sec.isValidEmail("not-an-email"), false);
  assert.equal(Sec.isValidTrxId("9K3L2M1N"), true);
  assert.equal(Sec.isValidTrxId("ab"), false);
  assert.equal(Sec.sanitizeTrxId(" 9k3l-2m 1n! "), "9K3L-2M1N");
});

test("csvCell prevents spreadsheet formula injection", () => {
  assert.equal(Sec.csvCell("=CMD|' /C calc'!A0"), `"'=CMD|' /C calc'!A0"`);
  assert.equal(Sec.csvCell("+1234"), `"'+1234"`);
  assert.equal(Sec.csvCell(`hello "world"`), `"hello ""world"""`);
});

// -------------------- 2. Pricing, Profit & Coupon Math --------------------
test("computeDiscountPct, computeProfit, and bulk price adjustments", () => {
  assert.equal(Sec.computeDiscountPct(70, 85), 18);
  assert.equal(Sec.computeDiscountPct(100, 100), 0);
  assert.deepEqual(Sec.computeProfit(100, 85), { profit: 15, marginPct: 15 });
  assert.equal(Sec.applyBulkPriceAdjustment(100, "percent", 10, 5), 110);
  assert.equal(Sec.applyBulkPriceAdjustment(70, "percent", 5, 5), 75);
  assert.equal(Sec.applyBulkPriceAdjustment(100, "fixed", -12, 0), 88);
  assert.equal(Sec.applyBulkPriceAdjustment(100, "set", 250, 0), 250);
  assert.equal(Sec.applyBulkPriceAdjustment(10, "fixed", -999, 0), 1);
});

test("computeCouponPreview enforces active, minOrder, maxDiscount & floor", () => {
  const cpPct = { type: "percent", value: 10, minOrder: 100, maxDiscount: 50, active: true };
  assert.equal(Sec.computeCouponPreview(cpPct, 80).ok, false);
  assert.equal(Sec.computeCouponPreview(cpPct, 200).discount, 20);
  assert.equal(Sec.computeCouponPreview(cpPct, 1000).discount, 50);

  const cpFixed = { type: "fixed", value: 50, minOrder: 20, maxDiscount: null, active: true };
  assert.equal(Sec.computeCouponPreview(cpFixed, 30).finalPrice, 1);
  assert.equal(Sec.computeCouponPreview({ ...cpFixed, active: false }, 500).ok, false);
  assert.equal(Sec.computeCouponPreview({ ...cpFixed, expiresAt: "2020-01-01T00:00:00Z" }, 500).ok, false);
});

// -------------------- 3. JavaScript Syntax & Data Integrity --------------------
test("All frontend JS files parse cleanly without syntax errors", () => {
  const jsFiles = ["security.js", "config.js", "data.js", "info-pages.js", "supabase-client.js", "app.js", "admin.js"];
  for (const f of jsFiles) {
    const code = fs.readFileSync(path.join(ROOT, f), "utf8");
    assert.doesNotThrow(() => new vm.Script(code, { filename: f }), `Syntax error in ${f}`);
  }
});

test("Catalog, banners, and info pages have zero broken local asset references", () => {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, "data.js"), "utf8"), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, "info-pages.js"), "utf8"), sandbox);

  const games = sandbox.window.DEFAULT_GAMES;
  const banners = sandbox.window.DEFAULT_BANNERS;
  const info = sandbox.window.DEFAULT_INFO_PAGES;

  assert.ok(games.length >= 10, "Expected at least 10 games including Roblox");
  assert.ok(games.some((g) => g.slug === "roblox"), "Roblox must be present");

  const mlbb = games.find((g) => g.slug === "mobile-legends");
  assert.ok(mlbb.requiresServerId === true, "Mobile Legends must require Zone/Server ID");
  const mlNames = mlbb.items.map((x) => x.name);
  assert.equal(new Set(mlNames).size, mlNames.length, "Mobile Legends package names must be unique");
  assert.ok(!mlbb.idLabel.toLowerCase().includes("activision"), "MLBB must not reference Activision ID");

  for (const g of games) {
    if (g.logoUrl) assert.ok(fs.existsSync(path.join(ROOT, g.logoUrl)), `Missing logo: ${g.logoUrl}`);
    if (g.file) assert.ok(fs.existsSync(path.join(ROOT, g.file)), `Missing game page: ${g.file}`);
    for (const it of g.items) {
      assert.ok(it.id && it.name && Number(it.price) > 0, `Invalid package in ${g.slug}`);
    }
  }
  for (const b of banners) {
    if (b.imageUrl) assert.ok(fs.existsSync(path.join(ROOT, b.imageUrl)), `Missing banner: ${b.imageUrl}`);
  }
  for (const k of ["about", "terms", "privacy", "refund"]) {
    assert.ok(info[k] && info[k].title && info[k].content.length > 40, `Missing info page: ${k}`);
  }
});

// -------------------- 4. HTML, Asset & Deprecated-File Hygiene --------------------
test("Every HTML page loads valid local assets and has no legacy insecure files", () => {
  const htmlFiles = fs.readdirSync(ROOT).filter((f) => f.endsWith(".html"));
  assert.ok(htmlFiles.length >= 16, "Expected all storefront + account + admin HTML pages");

  for (const f of htmlFiles) {
    const html = fs.readFileSync(path.join(ROOT, f), "utf8");
    const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
    for (const ref of refs) {
      if (/^(https?:|mailto:|tel:|#)/i.test(ref)) continue;
      assert.ok(fs.existsSync(path.join(ROOT, ref)), `Broken reference "${ref}" in ${f}`);
    }
  }

  const removed = [
    "firebase-config.js", "firebase-auth.js", "firebase-service.js",
    "firestore.rules", "payment-service.js", "apps-script.gs", "SETUP-ORDERS.txt",
    "functions/auto-topup.js", "functions/payment-webhook.js",
  ];
  for (const oldFile of removed) {
    assert.equal(fs.existsSync(path.join(ROOT, oldFile)), false, `Legacy file should be removed: ${oldFile}`);
  }
});

// -------------------- 5. Security Regression Checks (SQL + Edge Functions) --------------------
test("No hardcoded admin passwords, service_role keys, or live secrets in repo", () => {
  const scanDirs = [ROOT, path.join(ROOT, "supabase", "functions")];
  const badPatterns = [
    /PIN_KEY\s*=\s*['"]/,
    /YOUR_API_KEY_HERE/,
    /allow\s+create:\s*if\s+true/i,
    /service_role.*eyJ/i,
  ];
  for (const dir of scanDirs) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      if (!/\.(js|ts|html|sql)$/i.test(entry.name)) continue;
      const content = fs.readFileSync(path.join(dir, entry.name), "utf8");
      for (const rx of badPatterns) {
        assert.equal(rx.test(content), false, `Security regression ${rx} found in ${entry.name}`);
      }
    }
  }
});

test("Supabase SQL schema enables RLS on every sensitive table and protects privileged columns", () => {
  const sql = fs.readFileSync(path.join(ROOT, "supabase", "migrations", "0001_init.sql"), "utf8");
  const requiredTables = [
    "profiles", "site_settings", "sections", "games", "packages", "package_internal",
    "banners", "payment_methods", "coupons", "info_pages", "orders", "payments",
    "sell_requests", "wallet_transactions", "coupon_redemptions", "audit_logs",
  ];
  for (const t of requiredTables) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`, "i"), `RLS missing on ${t}`);
  }
  assert.match(sql, /protect_profile_privileged_columns/i);
  assert.match(sql, /create_order_atomic/i);
  assert.match(sql, /idx_orders_unique_trx/i);
  assert.match(sql, /mark_order_paid_atomic/i);
  assert.match(sql, /claim_order_for_auto_topup/i);
  assert.match(sql, /admin_bulk_update_prices/i);
  assert.match(sql, /admin_refund_to_wallet/i);
});

test("All Edge Function files exist and avoid wild-open unverified payment handling", () => {
  const fns = ["place-order", "create-payment", "payment-webhook", "sms-webhook", "auto-topup", "notify-order"];
  for (const fn of fns) {
    const p = path.join(ROOT, "supabase", "functions", fn, "index.ts");
    assert.ok(fs.existsSync(p), `Missing Edge Function: ${fn}`);
  }
  const webhook = fs.readFileSync(path.join(ROOT, "supabase", "functions", "payment-webhook", "index.ts"), "utf8");
  assert.match(webhook, /timingSafeEqual/);
  assert.match(webhook, /verify-payment/);
  assert.match(webhook, /mark_order_paid_atomic/);

  const sms = fs.readFileSync(path.join(ROOT, "supabase", "functions", "sms-webhook", "index.ts"), "utf8");
  assert.match(sms, /timingSafeEqual/);
  assert.match(sms, /SMS_ALLOWED_SENDERS/);

  const createPay = fs.readFileSync(path.join(ROOT, "supabase", "functions", "create-payment", "index.ts"), "utf8");
  assert.match(createPay, /total_amount/);
  assert.ok(!/body\.amount/.test(createPay), "create-payment must never trust body.amount");
});

// -------------------- 6. Local HTTP Server Smoke Check --------------------
test("Static server serves all key pages with HTTP 200", async () => {
  const server = http.createServer((req, res) => {
    const reqPath = (req.url || "/").split("?")[0];
    const file = path.join(ROOT, reqPath === "/" ? "index.html" : reqPath.slice(1));
    if (fs.existsSync(file) && fs.statSync(file).isFile()) {
      res.writeHead(200);
      fs.createReadStream(file).pipe(res);
    } else {
      res.writeHead(404);
      res.end("Not found");
    }
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    for (const p of ["/", "/mobile-legends.html", "/roblox.html", "/order.html", "/track.html", "/account.html", "/admin.html", "/info-about.html", "/info-terms.html", "/info-privacy.html", "/info-refund.html", "/images/banners/banner-3.svg", "/manifest.json", "/sitemap.xml", "/robots.txt"]) {
      const res = await fetch(`http://127.0.0.1:${port}${p}`);
      assert.equal(res.status, 200, `Expected HTTP 200 for ${p}`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
