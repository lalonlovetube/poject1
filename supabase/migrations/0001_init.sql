-- =====================================================================
-- InstantXP / GameTopUp BD — Production PostgreSQL Schema & Security
-- Free-tier Supabase compatible (NO credit card required)
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. UTILITY TRIGGERS & HELPERS
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. PROFILES (Customers & Admins)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  phone text not null default '',
  role text not null default 'customer' check (role in ('customer', 'admin')),
  wallet_balance numeric(12, 2) not null default 0 check (wallet_balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, phone, role, wallet_balance)
  values (
    new.id,
    lower(coalesce(new.email, '')),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.raw_user_meta_data ->> 'phone', ''),
    'customer',
    0
  )
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Strictly block clients from self-promoting role or mutating wallet_balance
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.role is distinct from old.role or new.wallet_balance is distinct from old.wallet_balance) then
    if coalesce(current_setting('app.allow_profile_privileged', true), '') <> '1'
       and coalesce(auth.role(), '') <> 'service_role'
       and session_user not in ('postgres', 'supabase_admin') then
      raise exception 'Forbidden: role and wallet_balance can only be updated by server functions.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_cols on public.profiles;
create trigger trg_protect_profile_cols
before update on public.profiles
for each row execute function public.protect_profile_privileged_columns();

-- ---------------------------------------------------------------------
-- 3. STORE CONFIGURATION & CATALOG TABLES
-- ---------------------------------------------------------------------
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  is_public boolean not null default true,
  updated_at timestamptz not null default now()
);

create trigger trg_site_settings_updated_at
before update on public.site_settings
for each row execute function public.set_updated_at();

create table if not exists public.sections (
  id text primary key,
  title text not null,
  sort_order integer not null default 0,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create trigger trg_sections_updated_at
before update on public.sections
for each row execute function public.set_updated_at();

create table if not exists public.games (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  section_id text references public.sections(id) on delete set null,
  title text not null,
  type text not null default 'topup' check (type in ('topup', 'pcgames')),
  icon text not null default '🎮',
  logo_url text not null default '',
  description text not null default '',
  id_label text not null default 'Player ID',
  id_placeholder text not null default 'Enter your ID',
  requires_server_id boolean not null default false,
  server_id_label text not null default 'Zone / Server ID',
  sort_order integer not null default 0,
  active boolean not null default true,
  featured boolean not null default false,
  updated_at timestamptz not null default now()
);

create trigger trg_games_updated_at
before update on public.games
for each row execute function public.set_updated_at();

create table if not exists public.packages (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9_-]{1,80}$'),
  game_slug text not null references public.games(slug) on delete cascade,
  name text not null,
  price numeric(12, 2) not null check (price > 0),
  old_price numeric(12, 2) check (old_price is null or old_price >= 0),
  badge text not null default '',
  note text not null default '',
  stock_status text not null default 'in_stock' check (stock_status in ('in_stock', 'low_stock', 'out_of_stock')),
  sort_order integer not null default 0,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create index if not exists idx_packages_game_slug on public.packages(game_slug, sort_order);

create trigger trg_packages_updated_at
before update on public.packages
for each row execute function public.set_updated_at();

-- Admin-only table so buying cost & reseller codes are NEVER leaked publicly
create table if not exists public.package_internal (
  package_id text primary key references public.packages(id) on delete cascade,
  cost_price numeric(12, 2) not null default 0 check (cost_price >= 0),
  provider_name text not null default '',
  provider_product_code text not null default '',
  updated_at timestamptz not null default now()
);

create trigger trg_package_internal_updated_at
before update on public.package_internal
for each row execute function public.set_updated_at();

create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  tag text not null default '',
  title text not null,
  subtitle text not null default '',
  btn_text text not null default 'Order Now',
  link_url text not null default '#games',
  image_url text not null default '',
  gradient text not null default 'from-violet-700 via-purple-800 to-indigo-950',
  sort_order integer not null default 0,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create trigger trg_banners_updated_at
before update on public.banners
for each row execute function public.set_updated_at();

create table if not exists public.payment_methods (
  id text primary key,
  label text not null,
  account_number text not null default '',
  account_type text not null default 'Personal' check (account_type in ('Personal', 'Agent', 'Merchant', 'Gateway', 'Wallet')),
  gateway_provider text not null default 'manual' check (gateway_provider in ('manual', 'uddoktapay', 'sslcommerz', 'wallet')),
  fee_percent numeric(5, 2) not null default 0 check (fee_percent >= 0 and fee_percent <= 20),
  top_text text not null default '',
  instruction text not null default '',
  sort_order integer not null default 0,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create trigger trg_payment_methods_updated_at
before update on public.payment_methods
for each row execute function public.set_updated_at();

create table if not exists public.coupons (
  code text primary key check (code = upper(code) and length(code) between 3 and 32),
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  discount_value numeric(12, 2) not null check (discount_value > 0),
  min_order numeric(12, 2) not null default 0 check (min_order >= 0),
  max_discount numeric(12, 2) check (max_discount is null or max_discount > 0),
  max_uses integer check (max_uses is null or max_uses > 0),
  per_user_limit integer not null default 1 check (per_user_limit >= 1),
  used_count integer not null default 0 check (used_count >= 0),
  expires_at timestamptz,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create trigger trg_coupons_updated_at
before update on public.coupons
for each row execute function public.set_updated_at();

create table if not exists public.info_pages (
  slug text primary key check (slug in ('about', 'terms', 'privacy', 'refund')),
  title text not null,
  content text not null default '',
  updated_at timestamptz not null default now()
);

create trigger trg_info_pages_updated_at
before update on public.info_pages
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 4. ORDERS, PAYMENTS, SELL REQUESTS, WALLET LEDGER & AUDIT LOGS
-- ---------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  idempotency_key text unique,
  user_id uuid references auth.users(id) on delete set null,
  game_slug text references public.games(slug) on delete set null,
  game_title text not null,
  package_id text references public.packages(id) on delete set null,
  package_name text not null,
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  cost_price_snapshot numeric(12, 2) not null default 0 check (cost_price_snapshot >= 0),
  discount_amount numeric(12, 2) not null default 0 check (discount_amount >= 0),
  fee_amount numeric(12, 2) not null default 0 check (fee_amount >= 0),
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  coupon_code text,
  player_id text not null,
  server_id text not null default '',
  customer_name text not null,
  customer_phone text not null,
  customer_email text not null,
  payment_method text not null,
  payment_provider text not null default 'manual' check (payment_provider in ('manual', 'uddoktapay', 'sslcommerz', 'wallet')),
  trx_id text,
  payer_number text not null default '',
  invoice_id text,
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'verifying', 'paid', 'failed', 'refunded')),
  status text not null default 'pending' check (status in ('pending', 'processing', 'manual_review', 'completed', 'cancelled', 'refunded')),
  public_note text not null default '',
  admin_note text not null default '',
  delivery_attempts integer not null default 0,
  delivery_log jsonb not null default '{}'::jsonb,
  paid_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_user_id on public.orders(user_id, created_at desc);
create index if not exists idx_orders_status on public.orders(status, created_at desc);
create index if not exists idx_orders_created_at on public.orders(created_at desc);

create unique index if not exists idx_orders_unique_trx
  on public.orders (upper(trx_id))
  where trx_id is not null and trx_id <> '' and payment_status <> 'failed';

create unique index if not exists idx_orders_unique_invoice
  on public.orders (invoice_id)
  where invoice_id is not null and invoice_id <> '';

create trigger trg_orders_updated_at
before update on public.orders
for each row execute function public.set_updated_at();

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  trx_id text not null unique,
  sender text not null,
  provider text not null default 'sms',
  amount numeric(12, 2) not null check (amount > 0),
  used boolean not null default false,
  order_id uuid references public.orders(id) on delete set null,
  raw_payload text not null default '',
  received_at timestamptz not null default now()
);

create index if not exists idx_payments_unused_trx on public.payments(upper(trx_id)) where used = false;

create table if not exists public.sell_requests (
  id uuid primary key default gen_random_uuid(),
  ref_code text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  game_name text not null,
  condition_platform text not null,
  seller_name text not null,
  seller_phone text not null,
  seller_email text not null default '',
  expected_price numeric(12, 2) not null check (expected_price > 0),
  status text not null default 'pending' check (status in ('pending', 'reviewing', 'accepted', 'rejected', 'completed')),
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_sell_requests_updated_at
before update on public.sell_requests
for each row execute function public.set_updated_at();

create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(12, 2) not null,
  tx_type text not null check (tx_type in ('topup', 'order_debit', 'order_refund', 'admin_credit', 'admin_debit')),
  order_id uuid references public.orders(id) on delete set null,
  note text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_wallet_tx_user on public.wallet_transactions(user_id, created_at desc);

create table if not exists public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_code text not null references public.coupons(code) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  customer_phone text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  actor_email text not null default '',
  action text not null,
  entity_type text not null,
  entity_id text not null default '',
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at on public.audit_logs(created_at desc);

-- ---------------------------------------------------------------------
-- 5. STRICT ROW LEVEL SECURITY (RLS)
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.site_settings enable row level security;
alter table public.sections enable row level security;
alter table public.games enable row level security;
alter table public.packages enable row level security;
alter table public.package_internal enable row level security;
alter table public.banners enable row level security;
alter table public.payment_methods enable row level security;
alter table public.coupons enable row level security;
alter table public.info_pages enable row level security;
alter table public.orders enable row level security;
alter table public.payments enable row level security;
alter table public.sell_requests enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.coupon_redemptions enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles
create policy "profiles_select_own_or_admin" on public.profiles
  for select using (auth.uid() = id or public.is_admin());
create policy "profiles_update_own_non_privileged" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Public catalog (read active only; admin manages all)
create policy "settings_select_public_or_admin" on public.site_settings
  for select using (is_public = true or public.is_admin());
create policy "settings_admin_all" on public.site_settings
  for all using (public.is_admin()) with check (public.is_admin());

create policy "sections_select_active_or_admin" on public.sections
  for select using (active = true or public.is_admin());
create policy "sections_admin_all" on public.sections
  for all using (public.is_admin()) with check (public.is_admin());

create policy "games_select_active_or_admin" on public.games
  for select using (active = true or public.is_admin());
create policy "games_admin_all" on public.games
  for all using (public.is_admin()) with check (public.is_admin());

create policy "packages_select_active_or_admin" on public.packages
  for select using (active = true or public.is_admin());
create policy "packages_admin_all" on public.packages
  for all using (public.is_admin()) with check (public.is_admin());

create policy "package_internal_admin_only" on public.package_internal
  for all using (public.is_admin()) with check (public.is_admin());

create policy "banners_select_active_or_admin" on public.banners
  for select using (active = true or public.is_admin());
create policy "banners_admin_all" on public.banners
  for all using (public.is_admin()) with check (public.is_admin());

create policy "payment_methods_select_active_or_admin" on public.payment_methods
  for select using (active = true or public.is_admin());
create policy "payment_methods_admin_all" on public.payment_methods
  for all using (public.is_admin()) with check (public.is_admin());

create policy "coupons_admin_only" on public.coupons
  for all using (public.is_admin()) with check (public.is_admin());

create policy "info_pages_public_read" on public.info_pages
  for select using (true);
create policy "info_pages_admin_write" on public.info_pages
  for all using (public.is_admin()) with check (public.is_admin());

-- Orders: NO direct public insert or select! Only own orders or admin.
create policy "orders_select_own_or_admin" on public.orders
  for select using (auth.uid() = user_id or public.is_admin());
create policy "orders_admin_update" on public.orders
  for update using (public.is_admin()) with check (public.is_admin());
create policy "orders_admin_delete" on public.orders
  for delete using (public.is_admin());

-- Sensitive tables: Admin only (service_role bypasses RLS automatically)
create policy "payments_admin_only" on public.payments
  for all using (public.is_admin()) with check (public.is_admin());

create policy "sell_requests_select_own_or_admin" on public.sell_requests
  for select using (auth.uid() = user_id or public.is_admin());
create policy "sell_requests_admin_modify" on public.sell_requests
  for update using (public.is_admin()) with check (public.is_admin());
create policy "sell_requests_admin_delete" on public.sell_requests
  for delete using (public.is_admin());

create policy "wallet_tx_select_own_or_admin" on public.wallet_transactions
  for select using (auth.uid() = user_id or public.is_admin());

create policy "coupon_redemptions_admin_only" on public.coupon_redemptions
  for all using (public.is_admin()) with check (public.is_admin());

create policy "audit_logs_admin_select" on public.audit_logs
  for select using (public.is_admin());

-- ---------------------------------------------------------------------
-- 6. PUBLIC STORE & ORDER TRACKING RPCs
-- ---------------------------------------------------------------------
create or replace function public.get_public_store()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'settings', coalesce((
      select jsonb_object_agg(key, value)
      from public.site_settings
      where is_public = true
    ), '{}'::jsonb),
    'sections', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'title', title, 'sortOrder', sort_order, 'active', active
      ) order by sort_order, title)
      from public.sections
      where active = true
    ), '[]'::jsonb),
    'games', coalesce((
      select jsonb_agg(jsonb_build_object(
        'slug', g.slug,
        'sectionId', g.section_id,
        'title', g.title,
        'type', g.type,
        'icon', g.icon,
        'logoUrl', g.logo_url,
        'desc', g.description,
        'idLabel', g.id_label,
        'idPlaceholder', g.id_placeholder,
        'requiresServerId', g.requires_server_id,
        'serverIdLabel', g.server_id_label,
        'sortOrder', g.sort_order,
        'featured', g.featured,
        'active', g.active,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', p.id,
            'name', p.name,
            'price', p.price,
            'oldPrice', p.old_price,
            'badge', p.badge,
            'note', p.note,
            'stock', p.stock_status,
            'sortOrder', p.sort_order,
            'active', p.active
          ) order by p.sort_order, p.price)
          from public.packages p
          where p.game_slug = g.slug and p.active = true
        ), '[]'::jsonb)
      ) order by g.sort_order, g.title)
      from public.games g
      where g.active = true
    ), '[]'::jsonb),
    'banners', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'tag', tag,
        'title', title,
        'text', subtitle,
        'btnText', btn_text,
        'linkUrl', link_url,
        'imageUrl', image_url,
        'grad', gradient,
        'sortOrder', sort_order,
        'active', active
      ) order by sort_order)
      from public.banners
      where active = true
    ), '[]'::jsonb),
    'paymentMethods', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'label', label,
        'number', account_number,
        'type', account_type,
        'provider', gateway_provider,
        'feePercent', fee_percent,
        'topText', top_text,
        'instruction', instruction,
        'sortOrder', sort_order,
        'active', active
      ) order by sort_order)
      from public.payment_methods
      where active = true
    ), '[]'::jsonb),
    'pages', coalesce((
      select jsonb_object_agg(slug, jsonb_build_object('title', title, 'content', content))
      from public.info_pages
    ), '{}'::jsonb)
  );
$$;

-- Safe non-PII recent orders ticker
create or replace function public.get_recent_orders(p_limit integer default 8)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(row_data), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'name', left(split_part(trim(customer_name), ' ', 1), 18),
      'game', game_title,
      'pkg', package_name,
      'price', total_amount,
      'completedAt', coalesce(delivered_at, updated_at)
    ) as row_data
    from public.orders
    where status = 'completed'
    order by coalesce(delivered_at, updated_at) desc
    limit greatest(1, least(coalesce(p_limit, 8), 20))
  ) sub;
$$;

-- Internal coupon validation helper
create or replace function public._compute_coupon_discount(
  p_code text,
  p_amount numeric,
  p_user_id uuid,
  p_phone text
)
returns table(valid boolean, code text, discount numeric, message text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_cp public.coupons%rowtype;
  v_user_uses integer := 0;
  v_discount numeric(12, 2) := 0;
begin
  if v_code = '' then
    return query select false, ''::text, 0::numeric, ''::text;
    return;
  end if;

  select * into v_cp
  from public.coupons c
  where c.code = v_code
  for update;

  if not found or not v_cp.active then
    return query select false, v_code, 0::numeric, 'কুপন কোডটি সঠিক নয় বা নিষ্ক্রিয়।';
    return;
  end if;

  if v_cp.expires_at is not null and v_cp.expires_at < now() then
    return query select false, v_code, 0::numeric, 'কুপনটির মেয়াদ শেষ হয়ে গেছে।';
    return;
  end if;

  if p_amount < v_cp.min_order then
    return query select false, v_code, 0::numeric, format('এই কুপনের জন্য ন্যূনতম ৳%s অর্ডার করতে হবে।', v_cp.min_order);
    return;
  end if;

  if v_cp.max_uses is not null and v_cp.used_count >= v_cp.max_uses then
    return query select false, v_code, 0::numeric, 'কুপনটির ব্যবহারের সীমা শেষ হয়ে গেছে।';
    return;
  end if;

  select count(*) into v_user_uses
  from public.coupon_redemptions cr
  where cr.coupon_code = v_code
    and (
      (p_user_id is not null and cr.user_id = p_user_id)
      or (coalesce(p_phone, '') <> '' and cr.customer_phone = p_phone)
    );

  if v_user_uses >= v_cp.per_user_limit then
    return query select false, v_code, 0::numeric, 'আপনি এই কুপনটি ইতিমধ্যেই সর্বোচ্চ বার ব্যবহার করেছেন।';
    return;
  end if;

  if v_cp.discount_type = 'percent' then
    v_discount := round((p_amount * v_cp.discount_value) / 100.0, 2);
  else
    v_discount := v_cp.discount_value;
  end if;

  if v_cp.max_discount is not null then
    v_discount := least(v_discount, v_cp.max_discount);
  end if;

  v_discount := greatest(0, least(v_discount, greatest(0, p_amount - 1)));
  return query select true, v_cp.code, v_discount, 'কুপন সফলভাবে প্রয়োগ হয়েছে!';
end;
$$;

revoke all on function public._compute_coupon_discount(text, numeric, uuid, text) from public, anon, authenticated;

create or replace function public.preview_coupon(
  p_code text,
  p_package_id text,
  p_phone text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pkg public.packages%rowtype;
  v_res record;
begin
  select * into v_pkg from public.packages where id = p_package_id and active = true;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'প্যাকেজ পাওয়া যায়নি।');
  end if;

  select * into v_res
  from public._compute_coupon_discount(p_code, v_pkg.price, auth.uid(), trim(coalesce(p_phone, '')));

  if not v_res.valid then
    return jsonb_build_object('ok', false, 'message', v_res.message);
  end if;

  return jsonb_build_object(
    'ok', true,
    'code', v_res.code,
    'unitPrice', v_pkg.price,
    'discount', v_res.discount,
    'finalPrice', v_pkg.price - v_res.discount,
    'message', v_res.message
  );
end;
$$;

-- Server-authoritative atomic order creation (CLIENT PRICE IS NEVER TRUSTED)
create or replace function public.create_order_atomic(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_pkg_id text := trim(coalesce(p_payload ->> 'packageId', ''));
  v_game_slug text := trim(coalesce(p_payload ->> 'gameSlug', ''));
  v_player_id text := left(trim(coalesce(p_payload ->> 'playerId', '')), 120);
  v_server_id text := left(trim(coalesce(p_payload ->> 'serverId', '')), 60);
  v_name text := left(trim(coalesce(p_payload ->> 'customerName', '')), 80);
  v_phone text := regexp_replace(trim(coalesce(p_payload ->> 'customerPhone', '')), '[^0-9]', '', 'g');
  v_email text := lower(left(trim(coalesce(p_payload ->> 'customerEmail', '')), 120));
  v_pm_id text := trim(coalesce(p_payload ->> 'paymentMethod', ''));
  v_trx text := upper(regexp_replace(trim(coalesce(p_payload ->> 'trxId', '')), '\s+', '', 'g'));
  v_payer text := left(trim(coalesce(p_payload ->> 'payerNumber', '')), 20);
  v_coupon_code text := upper(trim(coalesce(p_payload ->> 'couponCode', '')));
  v_idem text := nullif(left(trim(coalesce(p_payload ->> 'idempotencyKey', '')), 80), '');

  v_existing public.orders%rowtype;
  v_pkg public.packages%rowtype;
  v_int public.package_internal%rowtype;
  v_game public.games%rowtype;
  v_pm public.payment_methods%rowtype;
  v_checkout jsonb;
  v_min_order numeric := 10;
  v_max_order numeric := 50000;
  v_require_email boolean := true;
  v_discount numeric(12, 2) := 0;
  v_applied_coupon text := null;
  v_fee numeric(12, 2) := 0;
  v_total numeric(12, 2) := 0;
  v_order_code text;
  v_payment_status text := 'unpaid';
  v_status text := 'pending';
  v_sms_pay public.payments%rowtype;
  v_profile public.profiles%rowtype;
  v_order_id uuid;
  v_coupon_res record;
  v_paid_at timestamptz := null;
begin
  -- Idempotency guard against accidental double-clicks
  if v_idem is not null then
    select * into v_existing from public.orders where idempotency_key = v_idem;
    if found then
      return jsonb_build_object(
        'ok', true,
        'duplicate', true,
        'orderId', v_existing.id,
        'orderCode', v_existing.order_code,
        'totalAmount', v_existing.total_amount,
        'paymentProvider', v_existing.payment_provider,
        'paymentStatus', v_existing.payment_status,
        'status', v_existing.status
      );
    end if;
  end if;

  -- Check maintenance mode
  if coalesce((select (value ->> 'maintenanceMode')::boolean from public.site_settings where key = 'branding'), false)
     and not public.is_admin() then
    return jsonb_build_object('ok', false, 'message', 'ওয়েবসাইটে এখন মেইনটেন্যান্স চলছে। একটু পর আবার চেষ্টা করুন।');
  end if;

  -- Load checkout rules
  select value into v_checkout from public.site_settings where key = 'checkout';
  if v_checkout is not null then
    v_min_order := coalesce((v_checkout ->> 'minOrder')::numeric, 10);
    v_max_order := coalesce((v_checkout ->> 'maxOrder')::numeric, 50000);
    v_require_email := coalesce((v_checkout ->> 'requireEmail')::boolean, true);
  end if;

  -- Validate customer input
  if v_name = '' or length(v_name) < 2 then
    return jsonb_build_object('ok', false, 'message', 'আপনার সঠিক নাম লিখুন।');
  end if;
  if v_phone !~ '^01[3-9][0-9]{8}$' then
    return jsonb_build_object('ok', false, 'message', 'সঠিক বাংলাদেশি ফোন নম্বর দিন (01XXXXXXXXX)।');
  end if;
  if v_require_email and (v_email = '' or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    return jsonb_build_object('ok', false, 'message', 'সঠিক ইমেইল ঠিকানা দিন।');
  end if;
  if v_email <> '' and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return jsonb_build_object('ok', false, 'message', 'ইমেইল ঠিকানার ফরম্যাট সঠিক নয়।');
  end if;
  if v_player_id = '' then
    return jsonb_build_object('ok', false, 'message', 'Player ID / Delivery তথ্য দিন।');
  end if;

  -- Authoritative DB lookup of package + game
  select * into v_pkg from public.packages where id = v_pkg_id and active = true;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'নির্বাচিত প্যাকেজটি পাওয়া যায়নি বা বন্ধ আছে।');
  end if;
  if v_pkg.stock_status = 'out_of_stock' then
    return jsonb_build_object('ok', false, 'message', 'দুঃখিত, এই প্যাকেজটি বর্তমানে Out of Stock।');
  end if;

  select * into v_game from public.games where slug = coalesce(nullif(v_game_slug, ''), v_pkg.game_slug) and active = true;
  if not found or v_game.slug <> v_pkg.game_slug then
    return jsonb_build_object('ok', false, 'message', 'গেমটি পাওয়া যায়নি বা নিষ্ক্রিয়।');
  end if;
  if v_game.requires_server_id and v_server_id = '' then
    return jsonb_build_object('ok', false, 'message', format('%s প্রদান করা বাধ্যতামূলক।', v_game.server_id_label));
  end if;

  select * into v_int from public.package_internal where package_id = v_pkg.id;

  -- Authoritative DB lookup of payment method
  select * into v_pm from public.payment_methods where id = v_pm_id and active = true;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'নির্বাচিত পেমেন্ট মেথডটি সক্রিয় নয়।');
  end if;

  -- Server-side coupon computation
  if v_coupon_code <> '' then
    select * into v_coupon_res
    from public._compute_coupon_discount(v_coupon_code, v_pkg.price, v_uid, v_phone);
    if not v_coupon_res.valid then
      return jsonb_build_object('ok', false, 'message', v_coupon_res.message);
    end if;
    v_discount := v_coupon_res.discount;
    v_applied_coupon := v_coupon_res.code;
  end if;

  v_fee := round(((v_pkg.price - v_discount) * v_pm.fee_percent) / 100.0, 2);
  v_total := greatest(1, (v_pkg.price - v_discount) + v_fee);

  if v_total < v_min_order or v_total > v_max_order then
    return jsonb_build_object('ok', false, 'message', format('অর্ডার অ্যামাউন্ট ৳%s থেকে ৳%s এর মধ্যে হতে হবে।', v_min_order, v_max_order));
  end if;

  v_order_code := 'IXP' || upper(to_hex(extract(epoch from now())::bigint % 1048575)) || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));

  -- Handle payment provider atomically
  if v_pm.gateway_provider = 'wallet' then
    if v_uid is null then
      return jsonb_build_object('ok', false, 'message', 'ওয়ালেট দিয়ে পেমেন্ট করতে আগে লগইন করুন।');
    end if;

    select * into v_profile from public.profiles where id = v_uid for update;
    if not found or v_profile.wallet_balance < v_total then
      return jsonb_build_object('ok', false, 'message', 'আপনার ওয়ালেটে পর্যাপ্ত ব্যালেন্স নেই।');
    end if;

    perform set_config('app.allow_profile_privileged', '1', true);
    update public.profiles
      set wallet_balance = wallet_balance - v_total
      where id = v_uid;

    v_payment_status := 'paid';
    v_status := 'processing';
    v_paid_at := now();
    v_trx := 'WALLET-' || v_order_code;

  elsif v_pm.gateway_provider = 'manual' then
    if length(v_trx) < 6 or length(v_trx) > 32 or v_trx !~ '^[A-Z0-9_-]+$' then
      return jsonb_build_object('ok', false, 'message', 'সঠিক Transaction ID (TrxID) লিখুন (কমপক্ষে ৬ অক্ষর)।');
    end if;

    if exists (select 1 from public.orders where upper(trx_id) = v_trx and payment_status <> 'failed') then
      return jsonb_build_object('ok', false, 'message', 'এই Transaction ID আগেই ব্যবহার করা হয়েছে!');
    end if;

    -- Auto-match against verified unused SMS payment if present
    select * into v_sms_pay
    from public.payments
    where upper(trx_id) = v_trx and used = false
    for update;

    if found then
      if v_sms_pay.amount < v_total then
        return jsonb_build_object('ok', false, 'message', format('কম টাকা পাঠানো হয়েছে! প্রয়োজন ৳%s, পাওয়া গেছে ৳%s।', v_total, v_sms_pay.amount));
      end if;
      v_payment_status := 'paid';
      v_status := 'processing';
      v_paid_at := now();
    else
      v_payment_status := 'verifying';
      v_status := 'pending';
    end if;
  else
    -- Gateway checkout (uddoktapay / sslcommerz): Edge function will create invoice & redirect
    v_trx := null;
    v_payment_status := 'unpaid';
    v_status := 'pending';
  end if;

  insert into public.orders (
    order_code, idempotency_key, user_id,
    game_slug, game_title, package_id, package_name,
    unit_price, cost_price_snapshot, discount_amount, fee_amount, total_amount, coupon_code,
    player_id, server_id, customer_name, customer_phone, customer_email,
    payment_method, payment_provider, trx_id, payer_number,
    payment_status, status, paid_at
  ) values (
    v_order_code, v_idem, v_uid,
    v_game.slug, v_game.title, v_pkg.id, v_pkg.name,
    v_pkg.price, coalesce(v_int.cost_price, 0), v_discount, v_fee, v_total, v_applied_coupon,
    v_player_id, v_server_id, v_name, v_phone, v_email,
    v_pm.label, v_pm.gateway_provider, nullif(v_trx, ''), v_payer,
    v_payment_status, v_status, v_paid_at
  )
  returning id into v_order_id;

  if v_pm.gateway_provider = 'wallet' then
    insert into public.wallet_transactions (user_id, amount, tx_type, order_id, note, created_by)
    values (v_uid, -v_total, 'order_debit', v_order_id, format('Order %s (%s)', v_order_code, v_pkg.name), v_uid);
  end if;

  if v_sms_pay.id is not null then
    update public.payments
      set used = true, order_id = v_order_id
      where id = v_sms_pay.id;
  end if;

  if v_applied_coupon is not null then
    update public.coupons set used_count = used_count + 1 where code = v_applied_coupon;
    insert into public.coupon_redemptions (coupon_code, order_id, user_id, customer_phone)
    values (v_applied_coupon, v_order_id, v_uid, v_phone);
  end if;

  return jsonb_build_object(
    'ok', true,
    'orderId', v_order_id,
    'orderCode', v_order_code,
    'gameTitle', v_game.title,
    'packageName', v_pkg.name,
    'unitPrice', v_pkg.price,
    'discountAmount', v_discount,
    'feeAmount', v_fee,
    'totalAmount', v_total,
    'paymentMethod', v_pm.label,
    'paymentProvider', v_pm.gateway_provider,
    'paymentStatus', v_payment_status,
    'status', v_status,
    'autoVerified', (v_sms_pay.id is not null or v_pm.gateway_provider = 'wallet')
  );
end;
$$;

-- Safe order tracking: requires BOTH Order Code AND matching phone/email (or logged-in owner/admin)
create or replace function public.track_order(p_order_code text, p_contact text default '')
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(coalesce(p_order_code, '')));
  v_contact text := lower(trim(coalesce(p_contact, '')));
  v_phone text := regexp_replace(v_contact, '[^0-9]', '', 'g');
  v_ord public.orders%rowtype;
begin
  if v_code = '' then
    return jsonb_build_object('found', false, 'message', 'Order ID দিন।');
  end if;

  select * into v_ord from public.orders where upper(order_code) = v_code;
  if not found then
    return jsonb_build_object('found', false, 'message', 'এই Order ID পাওয়া যায়নি।');
  end if;

  if not (
    public.is_admin()
    or (auth.uid() is not null and v_ord.user_id = auth.uid())
    or (v_phone <> '' and length(v_phone) >= 11 and v_ord.customer_phone = v_phone)
    or (v_contact <> '' and position('@' in v_contact) > 0 and lower(v_ord.customer_email) = v_contact)
  ) then
    return jsonb_build_object(
      'found', false,
      'needsVerification', true,
      'message', 'নিরাপত্তার জন্য অর্ডারের সময় দেওয়া পূর্ণ ফোন নম্বর অথবা ইমেইল লিখুন।'
    );
  end if;

  return jsonb_build_object(
    'found', true,
    'orderCode', v_ord.order_code,
    'game', v_ord.game_title,
    'pkg', v_ord.package_name,
    'totalAmount', v_ord.total_amount,
    'discountAmount', v_ord.discount_amount,
    'paymentMethod', v_ord.payment_method,
    'paymentStatus', v_ord.payment_status,
    'status', v_ord.status,
    'note', v_ord.public_note,
    'createdAt', v_ord.created_at,
    'deliveredAt', v_ord.delivered_at
  );
end;
$$;

-- Used PC Game sell request (validated)
create or replace function public.submit_sell_request(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_game text := left(trim(coalesce(p_payload ->> 'gameName', '')), 120);
  v_cond text := left(trim(coalesce(p_payload ->> 'conditionPlatform', '')), 200);
  v_name text := left(trim(coalesce(p_payload ->> 'sellerName', '')), 80);
  v_phone text := regexp_replace(trim(coalesce(p_payload ->> 'sellerPhone', '')), '[^0-9]', '', 'g');
  v_email text := lower(left(trim(coalesce(p_payload ->> 'sellerEmail', '')), 120));
  v_price numeric := coalesce((p_payload ->> 'expectedPrice')::numeric, 0);
  v_ref text := 'SELL-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
begin
  if v_game = '' or v_name = '' or v_phone !~ '^01[3-9][0-9]{8}$' or v_price <= 0 or v_price > 500000 then
    return jsonb_build_object('ok', false, 'message', 'গেমের নাম, আপনার নাম, সঠিক ফোন নম্বর এবং যৌক্তিক দাম দিন।');
  end if;

  insert into public.sell_requests (ref_code, user_id, game_name, condition_platform, seller_name, seller_phone, seller_email, expected_price)
  values (v_ref, auth.uid(), v_game, v_cond, v_name, v_phone, v_email, v_price);

  return jsonb_build_object('ok', true, 'refCode', v_ref);
end;
$$;

-- ---------------------------------------------------------------------
-- 7. SERVICE-ROLE ONLY PAYMENT & AUTO-TOPUP ATOMIC FUNCTIONS
-- ---------------------------------------------------------------------
create or replace function public.mark_order_paid_atomic(
  p_order_id uuid,
  p_provider text,
  p_trx_id text,
  p_invoice_id text,
  p_paid_amount numeric,
  p_raw jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ord public.orders%rowtype;
begin
  select * into v_ord from public.orders where id = p_order_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'order_not_found');
  end if;

  if v_ord.payment_status = 'paid' then
    return jsonb_build_object('ok', true, 'alreadyPaid', true, 'orderCode', v_ord.order_code);
  end if;

  if p_paid_amount < v_ord.total_amount then
    update public.orders
      set admin_note = format('Underpaid webhook: received %s, expected %s', p_paid_amount, v_ord.total_amount),
          payment_status = 'failed'
      where id = p_order_id;
    return jsonb_build_object('ok', false, 'error', 'underpaid');
  end if;

  update public.orders
    set payment_status = 'paid',
        status = case when status = 'pending' then 'processing' else status end,
        payment_provider = coalesce(nullif(p_provider, ''), payment_provider),
        trx_id = coalesce(nullif(upper(p_trx_id), ''), trx_id),
        invoice_id = coalesce(nullif(p_invoice_id, ''), invoice_id),
        paid_at = now(),
        delivery_log = delivery_log || jsonb_build_object('paymentVerified', p_raw)
    where id = p_order_id;

  return jsonb_build_object('ok', true, 'alreadyPaid', false, 'orderCode', v_ord.order_code);
end;
$$;

revoke all on function public.mark_order_paid_atomic(uuid, text, text, text, numeric, jsonb) from public, anon, authenticated;
grant execute on function public.mark_order_paid_atomic(uuid, text, text, text, numeric, jsonb) to service_role;

create or replace function public.claim_order_for_auto_topup(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ord public.orders%rowtype;
  v_int public.package_internal%rowtype;
begin
  select * into v_ord from public.orders where id = p_order_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if v_ord.payment_status <> 'paid' then
    return jsonb_build_object('ok', false, 'reason', 'not_paid');
  end if;
  if v_ord.status in ('completed', 'cancelled', 'refunded') then
    return jsonb_build_object('ok', false, 'reason', 'terminal_status');
  end if;
  if (v_ord.delivery_log ->> 'claiming') = 'true' then
    return jsonb_build_object('ok', false, 'reason', 'already_in_progress');
  end if;

  select * into v_int from public.package_internal where package_id = v_ord.package_id;

  update public.orders
    set delivery_attempts = delivery_attempts + 1,
        delivery_log = delivery_log || jsonb_build_object('claiming', true, 'claimedAt', now())
    where id = p_order_id;

  return jsonb_build_object(
    'ok', true,
    'orderId', v_ord.id,
    'orderCode', v_ord.order_code,
    'gameSlug', v_ord.game_slug,
    'packageName', v_ord.package_name,
    'playerId', v_ord.player_id,
    'serverId', v_ord.server_id,
    'providerProductCode', coalesce(v_int.provider_product_code, ''),
    'providerName', coalesce(v_int.provider_name, '')
  );
end;
$$;

revoke all on function public.claim_order_for_auto_topup(uuid) from public, anon, authenticated;
grant execute on function public.claim_order_for_auto_topup(uuid) to service_role;

-- ---------------------------------------------------------------------
-- 8. ADMIN RPCs (Strict is_admin() check + Immutable Audit Trail)
-- ---------------------------------------------------------------------
create or replace function public.admin_bulk_update_prices(p_updates jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item jsonb;
  v_old public.packages%rowtype;
  v_old_int public.package_internal%rowtype;
  v_count integer := 0;
  v_actor_email text := coalesce((select email from public.profiles where id = auth.uid()), '');
  v_new_price numeric;
  v_new_old numeric;
  v_new_cost numeric;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin access required.';
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_updates, '[]'::jsonb)) loop
    select * into v_old from public.packages where id = (v_item ->> 'id') for update;
    if not found then
      continue;
    end if;

    v_new_price := round((v_item ->> 'price')::numeric, 2);
    if v_new_price is null or v_new_price <= 0 then
      raise exception 'Invalid price for package %', v_old.id;
    end if;

    v_new_old := case
      when nullif(trim(coalesce(v_item ->> 'oldPrice', '')), '') is null then null
      else round((v_item ->> 'oldPrice')::numeric, 2)
    end;

    update public.packages
      set name = coalesce(nullif(trim(v_item ->> 'name'), ''), name),
          price = v_new_price,
          old_price = v_new_old,
          badge = coalesce(v_item ->> 'badge', badge),
          note = coalesce(v_item ->> 'note', note),
          stock_status = case
            when (v_item ->> 'stock') in ('in_stock', 'low_stock', 'out_of_stock') then (v_item ->> 'stock')
            else stock_status
          end,
          active = case
            when v_item ? 'active' then (v_item ->> 'active')::boolean
            else active
          end
      where id = v_old.id;

    select * into v_old_int from public.package_internal where package_id = v_old.id;
    v_new_cost := greatest(0, coalesce((v_item ->> 'costPrice')::numeric, coalesce(v_old_int.cost_price, 0)));

    insert into public.package_internal (package_id, cost_price, provider_name, provider_product_code)
    values (
      v_old.id,
      v_new_cost,
      coalesce(v_item ->> 'providerName', coalesce(v_old_int.provider_name, '')),
      coalesce(v_item ->> 'providerProductCode', coalesce(v_old_int.provider_product_code, ''))
    )
    on conflict (package_id) do update
      set cost_price = excluded.cost_price,
          provider_name = excluded.provider_name,
          provider_product_code = excluded.provider_product_code;

    if v_old.price is distinct from v_new_price or coalesce(v_old_int.cost_price, 0) is distinct from v_new_cost then
      insert into public.audit_logs (actor_id, actor_email, action, entity_type, entity_id, old_data, new_data)
      values (
        auth.uid(),
        v_actor_email,
        'price_update',
        'package',
        v_old.id,
        jsonb_build_object('name', v_old.name, 'price', v_old.price, 'oldPrice', v_old.old_price, 'costPrice', coalesce(v_old_int.cost_price, 0)),
        jsonb_build_object('name', coalesce(nullif(trim(v_item ->> 'name'), ''), v_old.name), 'price', v_new_price, 'oldPrice', v_new_old, 'costPrice', v_new_cost)
      );
    end if;

    v_count := v_count + 1;
  end loop;

  return jsonb_build_object('ok', true, 'updated', v_count);
end;
$$;

create or replace function public.admin_update_order(
  p_order_id uuid,
  p_status text,
  p_payment_status text,
  p_public_note text,
  p_admin_note text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ord public.orders%rowtype;
  v_actor_email text := coalesce((select email from public.profiles where id = auth.uid()), '');
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin access required.';
  end if;

  select * into v_ord from public.orders where id = p_order_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'অর্ডার পাওয়া যায়নি।');
  end if;

  update public.orders
    set status = p_status,
        payment_status = p_payment_status,
        public_note = coalesce(p_public_note, public_note),
        admin_note = coalesce(p_admin_note, admin_note),
        paid_at = case when p_payment_status = 'paid' and paid_at is null then now() else paid_at end,
        delivered_at = case when p_status = 'completed' and delivered_at is null then now() else delivered_at end
    where id = p_order_id;

  insert into public.audit_logs (actor_id, actor_email, action, entity_type, entity_id, old_data, new_data)
  values (
    auth.uid(), v_actor_email, 'order_update', 'order', v_ord.order_code,
    jsonb_build_object('status', v_ord.status, 'paymentStatus', v_ord.payment_status, 'publicNote', v_ord.public_note),
    jsonb_build_object('status', p_status, 'paymentStatus', p_payment_status, 'publicNote', p_public_note)
  );

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_refund_to_wallet(p_order_id uuid, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ord public.orders%rowtype;
  v_actor_email text := coalesce((select email from public.profiles where id = auth.uid()), '');
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin access required.';
  end if;

  select * into v_ord from public.orders where id = p_order_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'অর্ডার পাওয়া যায়নি।');
  end if;
  if v_ord.user_id is null then
    return jsonb_build_object('ok', false, 'message', 'এই অর্ডারটি গেস্ট অর্ডার (লগইন অ্যাকাউন্ট নেই), তাই ওয়ালেটে রিফান্ড করা যাবে না।');
  end if;
  if v_ord.payment_status = 'refunded' then
    return jsonb_build_object('ok', false, 'message', 'এই অর্ডারটি আগেই রিফান্ড করা হয়েছে।');
  end if;
  if v_ord.payment_status <> 'paid' then
    return jsonb_build_object('ok', false, 'message', 'শুধু Paid অর্ডার রিফান্ড করা যাবে।');
  end if;

  perform set_config('app.allow_profile_privileged', '1', true);
  update public.profiles
    set wallet_balance = wallet_balance + v_ord.total_amount
    where id = v_ord.user_id;

  update public.orders
    set payment_status = 'refunded',
        status = 'refunded',
        public_note = coalesce(nullif(p_note, ''), 'Refunded to your wallet balance.')
    where id = p_order_id;

  insert into public.wallet_transactions (user_id, amount, tx_type, order_id, note, created_by)
  values (v_ord.user_id, v_ord.total_amount, 'order_refund', v_ord.id, format('Refund %s: %s', v_ord.order_code, p_note), auth.uid());

  insert into public.audit_logs (actor_id, actor_email, action, entity_type, entity_id, old_data, new_data)
  values (
    auth.uid(), v_actor_email, 'order_refund_wallet', 'order', v_ord.order_code,
    jsonb_build_object('status', v_ord.status, 'paymentStatus', v_ord.payment_status),
    jsonb_build_object('refundedAmount', v_ord.total_amount, 'note', p_note)
  );

  return jsonb_build_object('ok', true, 'refundedAmount', v_ord.total_amount);
end;
$$;

create or replace function public.admin_adjust_wallet(p_email text, p_amount numeric, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prof public.profiles%rowtype;
  v_actor_email text := coalesce((select email from public.profiles where id = auth.uid()), '');
  v_tx_type text;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin access required.';
  end if;
  if p_amount = 0 or abs(p_amount) > 100000 then
    return jsonb_build_object('ok', false, 'message', 'সঠিক পরিমাণ দিন (-100000 থেকে +100000)।');
  end if;

  select * into v_prof from public.profiles where lower(email) = lower(trim(p_email)) for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'এই ইমেইলের কোনো ইউজার পাওয়া যায়নি।');
  end if;
  if v_prof.wallet_balance + p_amount < 0 then
    return jsonb_build_object('ok', false, 'message', 'ইউজারের ব্যালেন্স নেগেটিভ হতে পারবে না।');
  end if;

  perform set_config('app.allow_profile_privileged', '1', true);
  update public.profiles set wallet_balance = wallet_balance + p_amount where id = v_prof.id;

  v_tx_type := case when p_amount > 0 then 'admin_credit' else 'admin_debit' end;

  insert into public.wallet_transactions (user_id, amount, tx_type, note, created_by)
  values (v_prof.id, p_amount, v_tx_type, coalesce(p_note, ''), auth.uid());

  insert into public.audit_logs (actor_id, actor_email, action, entity_type, entity_id, old_data, new_data)
  values (
    auth.uid(), v_actor_email, 'wallet_adjust', 'profile', v_prof.email,
    jsonb_build_object('walletBalance', v_prof.wallet_balance),
    jsonb_build_object('delta', p_amount, 'newBalance', v_prof.wallet_balance + p_amount, 'note', p_note)
  );

  return jsonb_build_object('ok', true, 'newBalance', v_prof.wallet_balance + p_amount);
end;
$$;

create or replace function public.admin_delete_order(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ord public.orders%rowtype;
  v_actor_email text := coalesce((select email from public.profiles where id = auth.uid()), '');
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: Admin access required.';
  end if;

  select * into v_ord from public.orders where id = p_order_id;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'অর্ডার পাওয়া যায়নি।');
  end if;

  insert into public.audit_logs (actor_id, actor_email, action, entity_type, entity_id, old_data, new_data)
  values (
    auth.uid(), v_actor_email, 'order_delete', 'order', v_ord.order_code,
    to_jsonb(v_ord), null
  );

  delete from public.orders where id = p_order_id;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_get_dashboard_stats()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when not public.is_admin() then
    jsonb_build_object('ok', false, 'error', 'Unauthorized')
  else
    jsonb_build_object(
      'ok', true,
      'revenue', coalesce((select sum(total_amount) from public.orders where status = 'completed'), 0),
      'estimatedProfit', coalesce((select sum((total_amount - cost_price_snapshot)) from public.orders where status = 'completed'), 0),
      'totalOrderVolume', coalesce((select sum(total_amount) from public.orders where payment_status = 'paid'), 0),
      'pendingCount', (select count(*) from public.orders where status in ('pending', 'processing', 'manual_review')),
      'completedCount', (select count(*) from public.orders where status = 'completed'),
      'totalOrders', (select count(*) from public.orders),
      'totalUsers', (select count(*) from public.profiles),
      'totalGames', (select count(*) from public.games),
      'totalPackages', (select count(*) from public.packages),
      'sellRequestsPending', (select count(*) from public.sell_requests where status = 'pending'),
      'unusedPayments', (select count(*) from public.payments where used = false)
    )
  end;
$$;

-- Restrict helper/privileged RPC execution explicitly
grant execute on function public.get_public_store() to anon, authenticated;
grant execute on function public.get_recent_orders(integer) to anon, authenticated;
grant execute on function public.preview_coupon(text, text, text) to anon, authenticated;
grant execute on function public.create_order_atomic(jsonb) to anon, authenticated, service_role;
grant execute on function public.track_order(text, text) to anon, authenticated;
grant execute on function public.submit_sell_request(jsonb) to anon, authenticated;
grant execute on function public.admin_bulk_update_prices(jsonb) to authenticated;
grant execute on function public.admin_update_order(uuid, text, text, text, text) to authenticated;
grant execute on function public.admin_refund_to_wallet(uuid, text) to authenticated;
grant execute on function public.admin_adjust_wallet(text, numeric, text) to authenticated;
grant execute on function public.admin_delete_order(uuid) to authenticated;
grant execute on function public.admin_get_dashboard_stats() to authenticated;
