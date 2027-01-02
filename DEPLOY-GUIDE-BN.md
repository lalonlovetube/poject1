# InstantXP v2 — সম্পূর্ণ ফ্রি সেটআপ ও ডিপ্লয় গাইড (কোনো ইন্টারন্যাশনাল কার্ড লাগবে না)

এই গাইডটি অনুসরণ করে আপনি **১০–১৫ মিনিটের মধ্যে** পুরো ওয়েবসাইট, লগইন, অ্যাডমিন প্যানেল, প্রাইস ম্যানেজার, অর্ডার সিস্টেম, টেলিগ্রাম অ্যালার্ট এবং ইমেইল নোটিফিকেশন সম্পূর্ণ ফ্রিতে চালু করতে পারবেন।

---

## ধাপ ১ — ফ্রি Supabase প্রজেক্ট খুলুন (কার্ড লাগে না)
1. [supabase.com](https://supabase.com) এ গিয়ে **GitHub দিয়ে Sign In** করুন।
2. **New Project** ক্লিক করুন:
   - Project Name: `instantxp`
   - Region: `Singapore (ap-southeast-1)` *(বাংলাদেশ থেকে সবচেয়ে ফাস্ট)*
   - শক্ত একটি Database Password সেট করুন (কোথাও সেভ রাখুন)।
3. প্রজেক্ট তৈরি হলে **SQL Editor → New Query** এ যান:
   - প্রথমে `supabase/migrations/0001_init.sql` ফাইলের পুরো কোড পেস্ট করে **Run** করুন।
   - এরপর `supabase/seed.sql` ফাইলের পুরো কোড পেস্ট করে **Run** করুন।

---

## ধাপ ২ — ওয়েবসাইটের সাথে Supabase কানেক্ট করুন
1. Supabase Dashboard → **Project Settings → API** থেকে এই ২টি পাবলিক মান কপি করুন:
   - **Project URL** (`https://xxxxx.supabase.co`)
   - **anon public key** (`eyJ...`)
   *(সতর্কতা: কখনোই `service_role` key ওয়েবসাইটের `config.js`-এ বসাবেন না!)*
2. `config.js` ফাইলে বসান:
   ```js
   supabaseUrl: "https://YOUR_PROJECT_REF.supabase.co",
   supabaseAnonKey: "YOUR_ANON_PUBLIC_KEY",
   ```
3. GitHub-এ পুশ করুন।

---

## ধাপ ৩ — নিজের Admin অ্যাকাউন্ট তৈরি করুন (সবচেয়ে নিরাপদ পদ্ধতি)
1. আপনার ওয়েবসাইটের `account.html` পেজে গিয়ে **Sign Up** করুন (আপনার নিজের ইমেইল ও শক্ত পাসওয়ার্ড দিয়ে)।
2. Supabase Dashboard → **Authentication → Users** থেকে ইমেইল কনফার্ম করুন (অথবা টেস্টের জন্য *Confirm email* সাময়িক বন্ধ রাখতে পারেন)।
3. Supabase **SQL Editor**-এ নিচের SQL চালিয়ে নিজেকে **admin** বানান:
   ```sql
   update public.profiles
   set role = 'admin'
   where email = 'YOUR_EMAIL@gmail.com';
   ```
4. এখন `admin.html`-এ আপনার ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন!
   - **Price Manager** ট্যাবে গিয়ে সব গেমের দাম, ডিসকাউন্ট, Buying Cost, Profit %, Stock ও Reseller Code এক জায়গা থেকে বদলাতে পারবেন।

---

## ধাপ ৪ — Google Login চালু করুন (ঐচ্ছিক, ফ্রি)
1. Google Cloud Console → **APIs & Services → Credentials → OAuth Client ID (Web)** তৈরি করুন।
2. Authorized redirect URI হিসেবে Supabase Auth → **Providers → Google** এ দেখানো Callback URL বসান।
3. Client ID ও Secret Supabase Dashboard-এ পেস্ট করে Google Provider চালু করুন।

---

## ধাপ ৫ — Telegram Bot অর্ডার অ্যালার্ট (১০০% ফ্রি)
1. Telegram-এ **`@BotFather`** খুঁজে `/newbot` লিখুন → বটের নাম ও username দিন → **Bot Token** কপি করুন।
2. আপনার নতুন বটে গিয়ে একবার **Start** চাপুন।
3. ব্রাউজারে `https://api.telegram.org/bot<YOUR_BOT_TOKEN>/getUpdates` খুলে নিজের **`chat.id`** বের করুন।
4. এই ২টি মান Step 7-এ Supabase Secret হিসেবে সেট করবেন (GitHub বা `config.js`-এ নয়!)।

---

## ধাপ ৬ — ফ্রি ইমেইল নোটিফিকেশন (Resend — মাসে ৩,০০০ ইমেইল ফ্রি, কার্ড লাগে না)
1. [resend.com](https://resend.com) এ ফ্রি অ্যাকাউন্ট খুলুন।
2. **API Keys → Create API Key** থেকে কী তৈরি করে কপি করুন।
3. নিজের ডোমেইন থাকলে ডোমেইন ভেরিফাই করুন; টেস্টের জন্য `EMAIL_FROM=InstantXP <onboarding@resend.dev>` চলবে।

---

## ধাপ ৭ — Edge Functions ও Secret গুলো ডিপ্লয় করুন
কম্পিউটারে Supabase CLI দিয়ে:
```bash
npm install -g supabase
supabase login
supabase link --project-ref YOUR_PROJECT_REF

# Secret গুলো সেট করুন (কখনো GitHub-এ দেবেন না!)
supabase secrets set \
  ALLOWED_ORIGINS="https://lalonlovetube.github.io" \
  SITE_BASE_URL="https://lalonlovetube.github.io/projectone" \
  TELEGRAM_BOT_TOKEN="YOUR_TG_TOKEN" \
  TELEGRAM_CHAT_ID="YOUR_TG_CHAT_ID" \
  RESEND_API_KEY="YOUR_RESEND_KEY" \
  EMAIL_FROM="InstantXP <onboarding@resend.dev>" \
  SMS_WEBHOOK_SECRET="একটি-লম্বা-র‍্যান্ডম-স্ট্রিং-কমপক্ষে-৩২-অক্ষর" \
  SMS_ALLOWED_SENDERS="bKash,NAGAD,16216,ROCKET,UPAY"

# সব Edge Function ডিপ্লয় করুন
supabase functions deploy place-order
supabase functions deploy create-payment
supabase functions deploy payment-webhook
supabase functions deploy sms-webhook
supabase functions deploy auto-topup
supabase functions deploy notify-order
```

---

## ধাপ ৮ — পেমেন্ট গেটওয়ে অপশন (টেস্টিং থেকে প্রোডাকশন)
- **অপশন ১ (এখনই ফ্রি টেস্টিং):** **Manual bKash/Nagad/Rocket/Upay + Admin Verify** (ডিফল্ট চালু আছে!)। চাইলে **Admin → Payments / SMS** ট্যাবে ম্যানুয়ালি TrxID রেকর্ড করতে পারেন অথবা অ্যান্ড্রয়েড SMS Forwarder অ্যাপ দিয়ে `sms-webhook`-এ ফরোয়ার্ড করতে পারেন (`x-sms-secret` হেডারসহ)।
- **অপশন ২ (UddoktaPay Sandbox/Live):** অ্যাকাউন্ট খুলে `UDDOKTAPAY_API_KEY` ও `UDDOKTAPAY_BASE_URL` Secret হিসেবে সেট করুন এবং **Admin → Payment Methods** থেকে `Auto Pay (UddoktaPay)` Active করুন।
- **অপশন ৩ (SSLCommerz Official):** ট্রেড লাইসেন্স ও মার্চেন্ট অ্যাকাউন্ট হলে `SSLCOMMERZ_STORE_ID` ও `SSLCOMMERZ_STORE_PASS` সেট করে **Admin → Payment Methods** থেকে `SSLCommerz` Active করুন।
- **অপশন ৪ (Auto-Topup Reseller API):** অনুমোদিত রিসেলার API পেলে `TOPUP_API_URL`, `TOPUP_API_KEY` ও `INTERNAL_FUNCTION_SECRET` সেট করুন এবং **Price Manager**-এ প্রতিটি প্যাকেজের সঠিক `Reseller Code` বসান।

---

## ধাপ ৯ — ফ্রি হোস্টিং (GitHub Pages)
1. GitHub রিপোজিটরি → **Settings → Pages**।
2. **Source:** `Deploy from a branch` → Branch: `main` / `/ (root)` → **Save**।
3. ১ মিনিটের মধ্যে আপনার সাইট লাইভ: `https://lalonlovetube.github.io/projectone/`!

---

## গো লাইভ করার আগে ফাইনাল চেকলিস্ট
- [ ] **Admin → Brand, Notice & Pages** থেকে আসল WhatsApp, ফোন, ইমেইল, ঠিকানা ও সোশ্যাল লিংক বসানো হয়েছে।
- [ ] **Admin → Payment Methods** থেকে আসল bKash/Nagad/Rocket/Upay নম্বর বসানো হয়েছে।
- [ ] **Admin → Price Manager** থেকে প্রতিটি গেমের আসল Selling Price, Buying Cost ও Stock সেট করা হয়েছে।
- [ ] একটি টেস্ট অর্ডার দিয়ে ট্র্যাকিং, Admin verify ও Telegram/Email নোটিফিকেশন যাচাই করা হয়েছে।
- [ ] কোনো Secret বা `service_role` key GitHub-এ পুশ হয়নি।
