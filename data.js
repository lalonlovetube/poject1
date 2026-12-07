// =========================================================
// GAME CATEGORY, PACKAGE ER NAAM & DAAM (BDT)
// Nijer moto kore dam komate, barate ba notun item jog korun
// =========================================================

window.SECTIONS = [
  { title: "Mobile Game Topup", slugs: ["free-fire", "clash-of-clans", "pubg-mobile", "cod-mobile", "mobile-legends"] },
  { title: "PC Game Topup",     slugs: ["pubg-pc", "valorant", "cod-warzone" ] },
  { title: "Used PC Games",     slugs: ["pc-games"] }
];

window.CATEGORIES = [
  // -------------------- 1. FREE FIRE --------------------
  {
    slug: "free-fire",
    logo: "images/games/free-fire.png",
    file: "free-fire.html",
    title: "Free Fire",
    icon: "🔥",
    desc: "Free Fire Diamond top-up — Player UID diye instant delivery.",
    idLabel: "Free Fire UID",
    items: [
      { name: "115 Diamonds",       price: 70 },
      { name: "240 Diamonds",       price: 150 },
      { name: "610 Diamonds",       price: 450 },
      { name: "1240 Diamonds",      price: 900 },
      { name: "2530 Diamonds",      price: 1800 },
      { name: "Weekly Membership",  price: 70, badge: "OFFER FOR FIRST 200" },
      { name: "56000 Diamond",  price: 20000, badge: "HOT OFFER" },
      { name: "Monthly Membership", price: 780 },
      { name: "Level Up Pass",      price: 300 }
     
    ]
  },

  // -------------------- 2. CLASH OF CLANS --------------------
  {
    slug: "clash-of-clans",
    logo: "images/games/clash-of-clans.png",
    file: "clash-of-clans.html",
    title: "Clash of Clans",
    icon: "⚔️",
    desc: "Gems ebong Gold Pass — Player Tag diye.",
    idLabel: "Player Tag (#XXXX)",
    items: [
      { name: "500 Gems",           price: 550 },
      { name: "1200 Gems",          price: 1150 },
      { name: "2500 Gems",          price: 2300 },
      { name: "6500 Gems",          price: 5600 },
      { name: "Gold Pass (Season)", price: 1000, badge: "HOT" }
    ]
  },

  // -------------------- 3. PUBG MOBILE --------------------
  {
    slug: "pubg-mobile",
    logo: "images/games/pubg-mobile.png",
    file: "pubg-mobile.html",
    title: "PUBG Mobile",
    icon: "🪂",
    desc: "PUBG Mobile UC top-up — Character ID diye.",
    idLabel: "PUBG Mobile Character ID",
    items: [
      { name: "60 UC",       price: 90 },
      { name: "325 UC",      price: 450 },
      { name: "660 UC",      price: 900 },
      { name: "1800 UC",     price: 2250 },
      { name: "3850 UC",     price: 4500 },
      { name: "Royale Pass", price: 850, badge: "POPULAR" }
    ]
  },

  // -------------------- 4. COD MOBILE --------------------
  {
    slug: "cod-mobile",
    logo: "images/games/cod-mobile.png",
    file: "cod-mobile.html",
    title: "COD Mobile",
    icon: "🔫",
    desc: "Call of Duty Mobile CP top-up — UID diye.",
    idLabel: "COD Mobile UID",
    items: [
      { name: "80 CP",       price: 100 },
      { name: "420 CP",      price: 500 },
      { name: "880 CP",      price: 1000 },
      { name: "2400 CP",     price: 2600 },
      { name: "Battle Pass", price: 700 }
    ]
  },

  // -------------------- 5. PUBG PC --------------------
  {
    slug: "pubg-pc",
    logo: "images/games/pubg-pc.png",
    file: "pubg-pc.html",
    title: "PUBG PC",
    icon: "💻",
    desc: "PUBG: Battlegrounds (PC) — G-Coin ebong Battle Pass.",
    idLabel: "Steam Profile Link / ID",
    items: [
      { name: "G-Coin 100",  price: 130 },
      { name: "G-Coin 300",  price: 380 },
      { name: "G-Coin 1000", price: 1200 },
      { name: "Battle Pass", price: 1000 }
    ]
  },

  // -------------------- 6. VALORANT --------------------
  {
    slug: "valorant",
    logo: "images/games/valorant.png",
    file: "valorant.html",
    title: "Valorant",
    icon: "🎯",
    desc: "Valorant Points (VP) — Riot ID (Name#TAG) diye.",
    idLabel: "Riot ID (Name#TAG)",
    items: [
      { name: "475 VP",  price: 520 },
      { name: "1000 VP", price: 1050 },
      { name: "2050 VP", price: 2100 },
      { name: "3650 VP", price: 3650 },
      { name: "5350 VP", price: 5200 }
    ]
  },

  // -------------------- 7. COD WARZONE --------------------
  {
    slug: "cod-warzone",
    logo: "images/games/cod-warzone.png",
    file: "cod-warzone.html",
    title: "COD Warzone",
    icon: "🪖",
    desc: "Call of Duty: Warzone CP top-up — Activision ID diye.",
    idLabel: "Activision ID (Name#1234567)",
    items: [
      { name: "200 CP",      price: 260 },
      { name: "500 CP",      price: 620 },
      { name: "1100 CP",     price: 1250 },
      { name: "2400 CP",     price: 2500 },
      { name: "Battle Pass", price: 1350 }
    ]
  },

  // -------------------- 7. MOBILE LEGENDS --------------------
  {
    slug: "mobile-legends",
    logo: "images/games/mobile-legends.png",
    file: "mobile-legends.html",
    title: "Mobile Legends",
    icon: "🪖",
    desc: "MOBILE LEGENDS: MOBILE LEGENDS top-up — Activision ID diye.",
    idLabel: "Activision ID (Name#1234567)",
    items: [
      { name: "Diamnd 700",      price: 260 },
      { name: "Diamnd 700",      price: 620 },
      { name: "Diamnd 700",     price: 1250 }
     
    ]
  },

  // -------------------- 8. USED PC GAMES --------------------
  {
    slug: "pc-games",
    type: "pcgames",
    logo: "images/games/pc-games.png",
    file: "pc-games.html",
    title: "Used PC Games",
    icon: "🎮",
    desc: "Kom daame second-hand / used PC games kinun othoba apnar game bikri korun.",
    idLabel: "Delivery Email / Steam Link",
    items: [
      { name: "GTA V (Premium Edition)",    price: 750, note: "Rockstar / Epic account" },
      { name: "Red Dead Redemption 2",      price: 950, note: "Steam / Rockstar" },
      { name: "Cyberpunk 2077",             price: 850, note: "Steam / GOG" },
      { name: "EA Sports FC 24",            price: 650, note: "EA App" },
      { name: "Forza Horizon 5",            price: 900, note: "Steam / Xbox PC" },
      { name: "Assassin's Creed Valhalla",  price: 600, note: "Ubisoft Connect" }
    ]
  }
];