# InstantXP — Production Game Top-Up & Used PC Games Platform (v2)

A security-hardened, free-tier-ready game top-up storefront and A-to-Z Admin Panel built for **zero credit card required** testing and production growth.

## Architecture

- **Frontend (Static — GitHub Pages / Cloudflare Pages):** Clean HTML/CSS/JS with CSS-variable live theming, instant cached/default first paint, full mobile responsiveness, SEO metadata, Open Graph, PWA manifest, `sitemap.xml`, and `robots.txt`.
- **Unified Backend — Supabase (Free Tier, no card required):**
  - **PostgreSQL + Strict RLS (`supabase/migrations/0001_init.sql`)** — Public catalog, private admin-only buying costs (`package_internal`), atomic `create_order_atomic` RPC, immutable `wallet_transactions` ledger, and immutable `audit_logs`.
  - **Supabase Auth** — Customer login (Google OAuth + Email/Password + password reset) and strict role-based Admin access (`profiles.role = 'admin'`).
  - **Supabase Edge Functions (`supabase/functions/`)**:
    - `place-order` — Server-authoritative pricing, coupon/stock/Zone-ID checks, idempotency, Telegram + Email notifications.
    - `create-payment` — Pluggable checkout adapter (**UddoktaPay** & **SSLCommerz**), reads price strictly from DB.
    - `payment-webhook` — Timing-safe secret verification, server double-verification, `amount >= total_amount`, atomic idempotency.
    - `sms-webhook` — Optional free-testing MFS SMS webhook with official sender whitelist & outgoing-SMS filter.
    - `auto-topup` — Reseller API adapter with atomic claim lock & admin-editable product codes.
    - `notify-order` — Admin-triggered Telegram Bot & Resend Email notification dispatcher.
- **Admin Panel (`admin.html` + `admin.js`)** — Full **Price & Profit Manager** (inline editing, buying cost & margin %, bulk `% / ±৳ / exact` adjustments with rounding, CSV export/import), Orders (verify, refund to wallet, notify, real DB delete), Payments/SMS ledger, Games & Sections manager, Sell Requests, Hero Banners, Live Theme Studio, Dynamic Payment Methods, Coupons, Users & Wallet adjustments, Info Pages editor, and immutable Audit Log.

## Quick Local Preview & Tests

```bash
node tests/run-tests.mjs
```

No build step is required. Open `index.html` or serve the directory with any static server (`npx serve .` or VS Code Live Server). Without Supabase credentials in `config.js`, the site runs safely in **Preview / Demo Mode** (zero hardcoded passwords, zero fake live orders).

## Live Free Deployment

See **[DEPLOY-GUIDE-BN.md](./DEPLOY-GUIDE-BN.md)** for a step-by-step Bengali setup guide covering Supabase (free, no card), Admin bootstrap SQL, Telegram Bot alerts, Resend free email, optional SMS/UddoktaPay/SSLCommerz testing, and GitHub Pages.
