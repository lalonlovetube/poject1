-- =====================================================================
-- InstantXP / GameTopUp BD — Initial Seed Data
-- Run AFTER 0001_init.sql inside Supabase SQL Editor
-- Edit all numbers, links & prices freely from Admin Panel afterwards!
-- =====================================================================

-- Site Settings (Public)
insert into public.site_settings (key, value, is_public) values
  ('branding', '{
    "siteName": "InstantXP",
    "tagline": "Fast, Safe & Reliable Game Top-Up BD",
    "logoUrl": "images/brand/logo.png",
    "whatsapp": "8801XXXXXXXXX",
    "phone": "+880 1XXX-XXXXXX",
    "email": "support@example.com",
    "address": "Dhaka, Bangladesh",
    "hours": "সকাল ৮টা – রাত ১২টা",
    "facebook": "https://facebook.com/",
    "telegram": "https://t.me/",
    "group": "https://t.me/",
    "youtube": "https://youtube.com/",
    "discord": "",
    "appLink": "",
    "footerTitle": "InstantXP Top-Up BD",
    "footerTagline": "Fast, Safe & Reliable Game Top-Up",
    "footerNotice": "যেকোনো অর্ডার-সংক্রান্ত সমস্যার জন্য WhatsApp-এ আপনার Order ID এবং পেমেন্টের TrxID সহ মেসেজ দিন।",
    "footerWarn": "১৮ বছরের নিচে অভিভাবকের অনুমতি ছাড়া অর্ডার করা সম্পূর্ণ নিষিদ্ধ।",
    "year": 2026,
    "maintenanceMode": false,
    "maintenanceMsg": "ওয়েবসাইটে এখন মেইনটেন্যান্স চলছে। কিছুক্ষণের মধ্যেই ফিরে আসছি!"
  }'::jsonb, true),
  ('notice', '{
    "enabled": true,
    "text": "২–১০ মিনিটে ইনস্ট্যান্ট ডেলিভারি! ১৮ বছরের নিচে কেউ অভিভাবকের অনুমতি ছাড়া অর্ডার করবেন না।",
    "bg": "#6d28d9"
  }'::jsonb, true),
  ('popup', '{
    "enabled": false,
    "title": "Welcome Offer!",
    "message": "প্রথম অর্ডারে ৫% ছাড় পেতে WELCOME5 কুপন কোড ব্যবহার করুন।",
    "couponCode": "WELCOME5"
  }'::jsonb, true),
  ('theme', '{
    "preset": "Dark Cyber",
    "radius": 16,
    "fontFamily": "Hind Siliguri",
    "colors": {
      "bg": "#090b14",
      "bgGlow": "#171c36",
      "surface": "#101529",
      "card": "#141a32",
      "cardHover": "#1c2444",
      "primary": "#7c3aed",
      "primary2": "#9333ea",
      "accent": "#06b6d4",
      "text": "#f1f5f9",
      "muted": "#94a3b8",
      "success": "#10b981",
      "warning": "#f59e0b",
      "danger": "#ef4444"
    }
  }'::jsonb, true),
  ('checkout', '{
    "minOrder": 10,
    "maxOrder": 50000,
    "requireEmail": true,
    "autoUppercaseTrx": true,
    "orderNote": "পেমেন্ট সম্পন্ন হলে আপনার অর্ডার ২–১০ মিনিটের মধ্যে ডেলিভারি করা হবে। লগইন করে অর্ডার করলে সব ডিভাইস থেকে My Orders দেখতে পারবেন।"
  }'::jsonb, true)
on conflict (key) do nothing;

-- Sections
insert into public.sections (id, title, sort_order, active) values
  ('mobile-topup', 'Mobile Game Topup', 1, true),
  ('pc-topup',     'PC Game Topup',     2, true),
  ('used-pc',      'Used PC Games',     3, true)
on conflict (id) do nothing;

-- Games (note: Mobile Legends properly requires Zone ID / Server ID!)
insert into public.games (slug, section_id, title, type, icon, logo_url, description, id_label, id_placeholder, requires_server_id, server_id_label, sort_order, active, featured) values
  ('free-fire',      'mobile-topup', 'Free Fire',       'topup',   '🔥', 'images/games/free-fire.png',      'Free Fire Diamond টপ-আপ — শুধুমাত্র Player UID দিয়ে ইনস্ট্যান্ট ডেলিভারি।', 'Free Fire UID',              'যেমন: 1234567890',          false, '',                     1, true,  true),
  ('pubg-mobile',    'mobile-topup', 'PUBG Mobile',     'topup',   '🪂', 'images/games/pubg-mobile.png',    'PUBG Mobile UC টপ-আপ — Character ID দিয়ে দ্রুত ডেলিভারি।',                   'PUBG Character ID',          'যেমন: 5123456789',          false, '',                     2, true,  true),
  ('mobile-legends', 'mobile-topup', 'Mobile Legends',  'topup',   '🛡️', 'images/games/mobile-legends.png', 'Mobile Legends Diamonds — সঠিক User ID এবং Zone ID দিয়ে অর্ডার করুন।',        'MLBB User ID',               'যেমন: 12345678',            true,  'Zone ID (ব্র্যাকেটের সংখ্যা)', 3, true, true),
  ('clash-of-clans', 'mobile-topup', 'Clash of Clans',  'topup',   '⚔️', 'images/games/clash-of-clans.png', 'Gems এবং Gold Pass — Player Tag দিয়ে সরাসরি ডেলিভারি।',                       'Player Tag (#XXXX)',         'যেমন: #8YQ2L9P',            false, '',                     4, true,  false),
  ('cod-mobile',     'mobile-topup', 'COD Mobile',      'topup',   '🔫', 'images/games/cod-mobile.png',     'Call of Duty Mobile CP টপ-আপ — UID দিয়ে।',                                     'COD Mobile UID',             'যেমন: 6742819034',          false, '',                     5, true,  false),
  ('roblox',         'mobile-topup', 'Roblox',          'topup',   '🧱', 'images/games/roblox.png',         'Roblox Robux & Gift Card — দ্রুত ও নিরাপদ ডেলিভারি।',                           'Roblox Username',            'যেমন: @playername',         false, '',                     6, true,  false),
  ('pubg-pc',        'pc-topup',     'PUBG PC',         'topup',   '💻', 'images/games/pubg-pc.png',        'PUBG: Battlegrounds (PC) — G-Coin এবং Battle Pass।',                           'Steam Profile Link / ID',    'steamcommunity.com/id/...', false, '',                     7, true,  false),
  ('valorant',       'pc-topup',     'Valorant',        'topup',   '🎯', 'images/games/valorant.png',       'Valorant Points (VP) — Riot ID (Name#TAG) দিয়ে।',                              'Riot ID (Name#TAG)',         'যেমন: PlayerOne#BD1',       false, '',                     8, true,  false),
  ('cod-warzone',    'pc-topup',     'COD Warzone',     'topup',   '🪖', 'images/games/cod-warzone.png',    'Call of Duty: Warzone CP — Activision ID দিয়ে।',                               'Activision ID (Name#1234)',  'যেমন: Ghost#1234567',       false, '',                     9, true,  false),
  ('pc-games',       'used-pc',      'Used PC Games',   'pcgames', '🎮', 'images/games/pc-games.png',       'কম দামে Used PC Games কিনুন অথবা আপনার পুরোনো গেম আমাদের কাছে বিক্রি করুন।',   'Delivery Email / Steam Link','you@example.com',           false, '',                    10, true,  false)
on conflict (slug) do nothing;

-- Packages (Admin Panel থেকে যেকোনো সময় দাম, স্টক ও অফার বদলানো যাবে)
insert into public.packages (id, game_slug, name, price, old_price, badge, note, stock_status, sort_order, active) values
  -- Free Fire
  ('ff_115',     'free-fire', '115 Diamonds',        70,    85,   '',         '',                   'in_stock', 1, true),
  ('ff_240',     'free-fire', '240 Diamonds',        150,   170,  '',         '',                   'in_stock', 2, true),
  ('ff_610',     'free-fire', '610 Diamonds',        450,   490,  'POPULAR',  '',                   'in_stock', 3, true),
  ('ff_1240',    'free-fire', '1240 Diamonds',       900,   960,  '',         '',                   'in_stock', 4, true),
  ('ff_2530',    'free-fire', '2530 Diamonds',       1800,  1950, 'BEST VALUE','',                  'in_stock', 5, true),
  ('ff_weekly',  'free-fire', 'Weekly Membership',   160,   185,  'HOT',      'UID Delivery',       'in_stock', 6, true),
  ('ff_monthly', 'free-fire', 'Monthly Membership',  780,   840,  '',         'UID Delivery',       'in_stock', 7, true),
  ('ff_lvlup',   'free-fire', 'Level Up Pass',       300,   null, '',         '',                   'in_stock', 8, true),
  -- PUBG Mobile
  ('pubg_60',    'pubg-mobile', '60 UC',       90,   null, '',        '', 'in_stock', 1, true),
  ('pubg_325',   'pubg-mobile', '325 UC',      450,  480,  'POPULAR', '', 'in_stock', 2, true),
  ('pubg_660',   'pubg-mobile', '660 UC',      900,  960,  '',        '', 'in_stock', 3, true),
  ('pubg_1800',  'pubg-mobile', '1800 UC',     2250, 2400, '',        '', 'in_stock', 4, true),
  ('pubg_3850',  'pubg-mobile', '3850 UC',     4500, null, '',        '', 'in_stock', 5, true),
  ('pubg_rp',    'pubg-mobile', 'Royale Pass', 850,  null, 'HOT',     '', 'in_stock', 6, true),
  -- Mobile Legends (fixed names & prices!)
  ('ml_86',      'mobile-legends', '86 Diamonds',         160,  null, '',        '', 'in_stock', 1, true),
  ('ml_172',     'mobile-legends', '172 Diamonds',        320,  340,  'POPULAR', '', 'in_stock', 2, true),
  ('ml_257',     'mobile-legends', '257 Diamonds',        480,  null, '',        '', 'in_stock', 3, true),
  ('ml_706',     'mobile-legends', '706 Diamonds',        1250, 1320, '',        '', 'in_stock', 4, true),
  ('ml_weekly',  'mobile-legends', 'Weekly Diamond Pass', 220,  250,  'HOT',     '', 'in_stock', 5, true),
  -- Clash of Clans
  ('coc_500',    'clash-of-clans', '500 Gems',            550,  null, '',        '', 'in_stock', 1, true),
  ('coc_1200',   'clash-of-clans', '1200 Gems',           1100, 1180, 'POPULAR', '', 'in_stock', 2, true),
  ('coc_2500',   'clash-of-clans', '2500 Gems',           2300, null, '',        '', 'in_stock', 3, true),
  ('coc_6500',   'clash-of-clans', '6500 Gems',           5600, null, '',        '', 'in_stock', 4, true),
  ('coc_gold',   'clash-of-clans', 'Gold Pass (Season)',  750,  850,  'HOT',     '', 'in_stock', 5, true),
  -- COD Mobile
  ('codm_80',    'cod-mobile', '80 CP',       100,  null, '',        '', 'in_stock', 1, true),
  ('codm_420',   'cod-mobile', '420 CP',      500,  null, 'POPULAR', '', 'in_stock', 2, true),
  ('codm_880',   'cod-mobile', '880 CP',      1000, null, '',        '', 'in_stock', 3, true),
  ('codm_2400',  'cod-mobile', '2400 CP',     2600, null, '',        '', 'in_stock', 4, true),
  ('codm_bp',    'cod-mobile', 'Battle Pass', 700,  null, '',        '', 'in_stock', 5, true),
  -- Roblox
  ('rbx_80',     'roblox', '80 Robux',   140,  null, '',        '', 'in_stock', 1, true),
  ('rbx_400',    'roblox', '400 Robux',  620,  660,  'POPULAR', '', 'in_stock', 2, true),
  ('rbx_800',    'roblox', '800 Robux',  1200, null, '',        '', 'in_stock', 3, true),
  ('rbx_1700',   'roblox', '1700 Robux', 2450, null, '',        '', 'in_stock', 4, true),
  -- PUBG PC
  ('pubgpc_100',  'pubg-pc', 'G-Coin 100',  130,  null, '',        '', 'in_stock', 1, true),
  ('pubgpc_300',  'pubg-pc', 'G-Coin 300',  380,  null, '',        '', 'in_stock', 2, true),
  ('pubgpc_1000', 'pubg-pc', 'G-Coin 1000', 1200, null, 'POPULAR', '', 'in_stock', 3, true),
  ('pubgpc_bp',   'pubg-pc', 'Battle Pass', 1000, null, '',        '', 'in_stock', 4, true),
  -- Valorant
  ('val_475',    'valorant', '475 VP',  520,  null, '',        '', 'in_stock', 1, true),
  ('val_1000',   'valorant', '1000 VP', 1050, null, 'POPULAR', '', 'in_stock', 2, true),
  ('val_2050',   'valorant', '2050 VP', 2100, null, '',        '', 'in_stock', 3, true),
  ('val_3650',   'valorant', '3650 VP', 3650, null, '',        '', 'in_stock', 4, true),
  ('val_5350',   'valorant', '5350 VP', 5200, null, '',        '', 'in_stock', 5, true),
  -- COD Warzone
  ('wz_200',     'cod-warzone', '200 CP',      260,  null, '',        '', 'in_stock', 1, true),
  ('wz_500',     'cod-warzone', '500 CP',      620,  null, '',        '', 'in_stock', 2, true),
  ('wz_1100',    'cod-warzone', '1100 CP',     1250, null, 'POPULAR', '', 'in_stock', 3, true),
  ('wz_2400',    'cod-warzone', '2400 CP',     2500, null, '',        '', 'in_stock', 4, true),
  ('wz_bp',      'cod-warzone', 'Battle Pass', 1350, null, '',        '', 'in_stock', 5, true),
  -- Used PC Games
  ('pc_gtav',    'pc-games', 'GTA V (Premium Edition)',   750, 900,  'HOT',     'Rockstar / Epic', 'in_stock', 1, true),
  ('pc_rdr2',    'pc-games', 'Red Dead Redemption 2',     950, 1100, 'POPULAR', 'Steam / Rockstar','in_stock', 2, true),
  ('pc_cp2077',  'pc-games', 'Cyberpunk 2077',            850, null, '',        'Steam / GOG',     'in_stock', 3, true),
  ('pc_fc24',    'pc-games', 'EA Sports FC 24',           650, null, '',        'EA App',          'in_stock', 4, true),
  ('pc_fh5',     'pc-games', 'Forza Horizon 5',           900, null, '',        'Steam / Xbox PC', 'in_stock', 5, true),
  ('pc_acv',     'pc-games', 'Assassin''s Creed Valhalla',600, null, '',        'Ubisoft Connect', 'in_stock', 6, true)
on conflict (id) do nothing;

-- Private buying costs (Admin Panel-এ লাভ/মার্জিন দেখাবে, কাস্টমার দেখতে পারবে না)
insert into public.package_internal (package_id, cost_price, provider_name, provider_product_code)
select id, round(price * 0.90, 2), '', id
from public.packages
on conflict (package_id) do nothing;

-- Banners (all 3 images exist in images/banners/!)
insert into public.banners (tag, title, subtitle, btn_text, link_url, image_url, gradient, sort_order, active) values
  ('24/7 SERVICE', '২–১০ মিনিটে ইনস্ট্যান্ট ডেলিভারি', 'bKash, Nagad, Rocket বা Wallet দিয়ে অর্ডার করুন — কোন পাসওয়ার্ড লাগবে না।', 'অর্ডার করুন', '#games', 'images/banners/banner-1.jpg', 'from-violet-700 via-purple-800 to-indigo-950', 1, true),
  ('HOT OFFER',    'Free Fire Diamond সুপার অফার',     'UID দিয়ে সবচেয়ে কম দামে দ্রুত ডায়মন্ড ও মেম্বারশিপ টপ-আপ নিন।',            'টপ-আপ নিন',  'free-fire.html', 'images/banners/banner-2.jpg', 'from-orange-600 via-rose-700 to-purple-950', 2, true),
  ('PC STORE',     'Used PC Games কিনুন বা বিক্রি করুন','Steam, Epic ও Rockstar অ্যাকাউন্ট — সেরা দামে কেনাবেচা।',                    'দেখুন',      'pc-games.html',  'images/banners/banner-3.svg', 'from-cyan-700 via-blue-800 to-slate-950', 3, true);

-- Payment Methods (Manual ready for free testing; Gateway & Wallet pluggable!)
insert into public.payment_methods (id, label, account_number, account_type, gateway_provider, fee_percent, top_text, instruction, sort_order, active) values
  ('bkash',      'bKash',        '01XXXXXXXXX', 'Personal', 'manual',     0, 'bKash অ্যাপ থেকে Send Money করুন:', 'টাকা পাঠিয়ে নিচে সঠিক TrxID ও প্রেরক নম্বর লিখুন।', 1, true),
  ('nagad',      'Nagad',        '01XXXXXXXXX', 'Personal', 'manual',     0, 'Nagad অ্যাপ থেকে Send Money করুন:', 'টাকা পাঠিয়ে নিচে সঠিক TrxID ও প্রেরক নম্বর লিখুন।', 2, true),
  ('rocket',     'Rocket',       '01XXXXXXXXX', 'Personal', 'manual',     0, 'Rocket অ্যাপ থেকে Send Money করুন:', 'টাকা পাঠিয়ে নিচে সঠিক TrxID লিখুন।', 3, true),
  ('upay',       'Upay',         '01XXXXXXXXX', 'Personal', 'manual',     0, 'Upay অ্যাপ থেকে Send Money করুন:', 'টাকা পাঠিয়ে নিচে সঠিক TrxID লিখুন।', 4, true),
  ('wallet',     'My Wallet',    'Instant Balance', 'Wallet', 'wallet',   0, 'লগইন করা অ্যাকাউন্ট ব্যালেন্স থেকে ইনস্ট্যান্ট পেমেন্ট:', 'এক ক্লিকে সাথে সাথে পেমেন্ট সম্পন্ন হবে।', 5, true),
  ('uddoktapay', 'Auto Pay (UddoktaPay)', 'bKash / Nagad / Rocket Auto', 'Gateway', 'uddoktapay', 0, 'স্বয়ংক্রিয় পেমেন্ট গেটওয়ে (Sandbox/Live):', 'Place Order ক্লিক করলে নিরাপদ পেমেন্ট পেজে নিয়ে যাবে।', 6, false),
  ('sslcommerz', 'Card / MFS (SSLCommerz)', 'Visa / Master / MFS', 'Gateway', 'sslcommerz', 0, 'অফিশিয়াল SSLCommerz গেটওয়ে:', 'Place Order ক্লিক করলে নিরাপদ গেটওয়েতে নিয়ে যাবে।', 7, false)
on conflict (id) do nothing;

-- Sample Coupons
insert into public.coupons (code, discount_type, discount_value, min_order, max_discount, max_uses, per_user_limit, active) values
  ('WELCOME5', 'percent', 5,  100, 100, 500, 1, true),
  ('SAVE50',   'fixed',   50, 500, 50,  200, 1, true)
on conflict (code) do nothing;

-- Info Pages (fixes broken About/Terms/Privacy/Refund pages!)
insert into public.info_pages (slug, title, content) values
  ('about',   'About Us',
   'InstantXP হলো বাংলাদেশের একটি দ্রুত, নিরাপদ ও নির্ভরযোগ্য গেম টপ-আপ এবং Used PC Games প্ল্যাটফর্ম। আমরা কোনো গেম অ্যাকাউন্ট পাসওয়ার্ড ছাড়াই শুধু Player UID / Tag ব্যবহার করে সাধারণত ২–১০ মিনিটের মধ্যে ডেলিভারি দিই।'),
  ('terms',   'Terms & Conditions',
   '১. অর্ডার করার আগে আপনার Player UID / Zone ID ভালোভাবে যাচাই করুন। ভুল আইডিতে টপ-আপ চলে গেলে রিফান্ড সম্ভব নয়।
২. ১৮ বছরের নিচে অভিভাবকের অনুমতি ছাড়া অর্ডার করা নিষিদ্ধ।
৩. ভুয়া বা ব্যবহৃত TrxID দিলে অর্ডার বাতিল হবে এবং অ্যাকাউন্ট স্থগিত হতে পারে।'),
  ('privacy', 'Privacy Policy',
   'আমরা শুধুমাত্র আপনার অর্ডার ডেলিভারি ও সাপোর্টের জন্য নাম, ফোন নম্বর, ইমেইল এবং Player ID সংগ্রহ করি। আপনার ব্যক্তিগত তথ্য কোনো তৃতীয় পক্ষের কাছে বিক্রি বা শেয়ার করা হয় না। অর্ডার ট্র্যাকিংয়ে অতিরিক্ত যাচাই ছাড়া অন্য কেউ আপনার তথ্য দেখতে পারবে না।'),
  ('refund',  'Refund & Return Policy',
   'পেমেন্ট ভেরিফাই হওয়ার পর আমাদের কারণে অর্ডার ব্যর্থ হলে বা স্টক না থাকলে ২৪ ঘণ্টার মধ্যে আপনার Wallet ব্যালেন্সে অথবা একই পেমেন্ট নম্বরে টাকা ফেরত দেওয়া হবে। তবে ভুল Player ID দেওয়া হলে ডেলিভারির পর রিফান্ড প্রযোজ্য নয়।')
on conflict (slug) do nothing;
