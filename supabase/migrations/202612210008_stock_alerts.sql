-- MawjaFlow — Phase 4, migration 8: stock alerts, thresholds and push.
--
-- Three things land here:
--   * the low-stock threshold of a variant
--   * the push tokens of the users and the log of the alerts that were sent
--   * two views that answer the questions of the dashboard: the stock of a
--     variant with its sales speed, and the batches that expire (FIFO order)
--
-- The views are `security invoker`: the Row Level Security of the tables below
-- them still decides what the user sees, so a business never sees the stock of
-- another business.

-- The threshold below which a variant is low.
alter table public.variants
  add column low_stock_threshold numeric(12, 3);

create index variants_low_stock_idx
  on public.variants (business_id, low_stock_threshold)
  where low_stock_threshold is not null;

-- The kind of alert that can be sent.
create type public.alert_kind as enum ('low_stock', 'reorder', 'expiring', 'expired');

-- The push tokens of the users ----------------------------------------------------
create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  -- The owner of the token. A client cannot choose it: it is always the
  -- signed in user.
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The Expo push token of the phone.
  token text not null,
  platform text not null default 'unknown',
  -- The language of the app when the token was registered: the alert is sent
  -- in that language.
  language text not null default 'en',
  created_at timestamptz not null default now(),
  -- The last time the app saw this phone.
  last_seen_at timestamptz not null default now(),
  constraint push_tokens_token_not_blank check (char_length(btrim(token)) > 0),
  -- A token belongs to one phone: the same phone cannot be in two businesses.
  constraint push_tokens_token_unique unique (token),
  constraint push_tokens_id_business_unique unique (id, business_id)
);

create index push_tokens_business_idx on public.push_tokens (business_id);
create index push_tokens_user_idx on public.push_tokens (user_id);

-- The log of the alerts that were sent ---------------------------------------------
-- The scheduled Edge Function writes one row per alert and per day, so the same
-- alert is never sent twice.
create table public.stock_alerts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  kind public.alert_kind not null,
  variant_id uuid,
  batch_id uuid,
  -- The day of the alert: one alert per kind, per variant, per batch, per day.
  alert_date date not null default current_date,
  -- What was sent, for the history.
  payload jsonb not null default '{}'::jsonb,
  sent_at timestamptz not null default now(),
  constraint stock_alerts_id_business_unique unique (id, business_id)
);

create unique index stock_alerts_once_per_day
  on public.stock_alerts (
    business_id,
    kind,
    (coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid)),
    (coalesce(batch_id, '00000000-0000-0000-0000-000000000000'::uuid)),
    alert_date
  );

create index stock_alerts_business_idx on public.stock_alerts (business_id, alert_date desc);

-- The views --------------------------------------------------------------------------
-- The stock of a variant, its sales speed over the last 30 days and the quantity
-- to order. The sales speed is what makes the reorder suggestion possible: a
-- variant that sells 10 a day needs 300 pieces for 30 days of cover.
create or replace view public.variant_stock_summary
with (security_invoker = true)
as
with stock as (
  select
    b.variant_id,
    sum(b.qty) as qty
  from public.batches b
  group by b.variant_id
),
sales as (
  select
    m.variant_id,
    sum(m.qty) as sold_qty,
    count(*) as sale_count,
    max(m.created_at) as last_sale_at
  from public.stock_movements m
  where m.type = 'sell'
    and m.created_at >= now() - interval '30 days'
  group by m.variant_id
)
select
  v.id as variant_id,
  v.business_id,
  v.product_id,
  v.sku,
  v.size,
  v.colour,
  v.low_stock_threshold,
  coalesce(stock.qty, 0)::numeric as stock_qty,
  coalesce(sales.sold_qty, 0)::numeric as sold_qty_30d,
  coalesce(sales.sale_count, 0)::bigint as sale_count_30d,
  sales.last_sale_at,
  -- The average daily sales over the last 30 days.
  case
    when coalesce(sales.sold_qty, 0) > 0 then coalesce(sales.sold_qty, 0) / 30.0
    else 0::numeric
  end as avg_daily_sales,
  -- How many days the current stock lasts at that speed.
  case
    when coalesce(sales.sold_qty, 0) > 0
      then coalesce(stock.qty, 0) / (coalesce(sales.sold_qty, 0) / 30.0)
    else null::numeric
  end as days_of_cover,
  -- The quantity to order: the threshold of the variant, or the quantity that
  -- covers 30 days of sales, whichever is bigger.
  greatest(
    coalesce(v.low_stock_threshold - coalesce(stock.qty, 0), 0),
    case
      when coalesce(sales.sold_qty, 0) > 0
        then greatest(30.0 * (coalesce(sales.sold_qty, 0) / 30.0) - coalesce(stock.qty, 0), 0)
      else 0::numeric
    end
  )::numeric as suggested_qty,
  -- The stock is low when it reached the threshold of the variant.
  (
    v.low_stock_threshold is not null
    and coalesce(stock.qty, 0) <= v.low_stock_threshold
  ) as is_low_stock,
  -- A reorder is needed when the stock is low, or when it does not cover 30 days
  -- of the recent sales.
  (
    (
      v.low_stock_threshold is not null
      and coalesce(stock.qty, 0) <= v.low_stock_threshold
    )
    or (
      coalesce(sales.sold_qty, 0) > 0
      and coalesce(stock.qty, 0) / (coalesce(sales.sold_qty, 0) / 30.0) < 30.0
    )
  ) as needs_reorder
from public.variants v
left join stock on stock.variant_id = v.id
left join sales on sales.variant_id = v.id;

-- The batches that have an expiry date, the oldest first (FIFO).
create or replace view public.expiring_batches
with (security_invoker = true)
as
select
  b.id as batch_id,
  b.business_id,
  b.variant_id,
  v.product_id,
  v.sku,
  v.size,
  v.colour,
  b.lot_code,
  b.qty,
  b.expiry_date,
  (b.expiry_date - current_date) as days_left,
  case
    when b.expiry_date < current_date then 'expired'
    when b.expiry_date <= current_date + 30 then 'expiring_soon'
    else 'ok'
  end::text as status
from public.batches b
join public.variants v on v.id = b.variant_id
where b.expiry_date is not null
  and b.qty > 0;

-- Row Level Security -----------------------------------------------------------------
alter table public.push_tokens enable row level security;
alter table public.stock_alerts enable row level security;

-- A user reads their own token, an owner reads the tokens of the business.
create policy push_tokens_select on public.push_tokens
  for select to authenticated
  using (user_id = auth.uid() or public.is_business_owner(business_id));

-- A user registers their own phone. The user_id is always the signed in user.
create policy push_tokens_insert on public.push_tokens
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_business_member(business_id));

create policy push_tokens_update on public.push_tokens
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy push_tokens_delete on public.push_tokens
  for delete to authenticated
  using (user_id = auth.uid());

-- The members read the history of the alerts. They are written by the scheduled
-- Edge Function, with the service role key.
create policy stock_alerts_select on public.stock_alerts
  for select to authenticated
  using (public.is_business_member(business_id));

grant select, insert, update, delete on public.push_tokens to authenticated;
grant select on public.stock_alerts to authenticated;

-- The views are read by the app, through the Row Level Security of the tables
-- below them (`security invoker`).
grant select on public.variant_stock_summary to authenticated;
grant select on public.expiring_batches to authenticated;

-- The schedule of the alerts ----------------------------------------------------------
-- The recommended way is the schedule of the Edge Function in the Supabase dashboard
-- (Edge Functions -> stock-alerts -> Schedules -> 0 7 * * *). The block below is the
-- alternative, with pg_cron and pg_net: it needs the two secrets of the project in
-- the vault.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
    and exists (select 1 from pg_extension where extname = 'pg_net')
    and exists (select 1 from vault.decrypted_secrets where name = 'mawjaflow_project_url')
    and exists (select 1 from vault.decrypted_secrets where name = 'mawjaflow_service_role_key')
  then
    select cron.unschedule(jobid)
    from cron.job
    where jobname = 'mawjaflow-stock-alerts';

    select cron.schedule(
      'mawjaflow-stock-alerts',
      '15 7 * * *',
      $schedule$
        select net.http_post(
          url := (select decrypted_secret from vault.decrypted_secrets where name = 'mawjaflow_project_url')
            || '/functions/v1/stock-alerts',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer '
              || (select decrypted_secret from vault.decrypted_secrets where name = 'mawjaflow_service_role_key')
          ),
          body := '{}'::jsonb
        )
      $schedule$
    );
  else
    raise notice
      'The schedule of the alerts was not created. Use the schedule of the Edge Function in the Supabase dashboard, or add the two secrets mawjaflow_project_url and mawjaflow_service_role_key to the vault and run this migration again.';
  end if;
exception
  when others then
    raise notice 'The schedule of the alerts was not created: %', sqlerrm;
end;
$$;
