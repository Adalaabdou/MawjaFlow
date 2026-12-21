-- MawjaFlow — Phase 6, migration 9: the product ideas of the AI, and the views
-- of the analytics.
--
-- The ideas are suggestions, not decisions: the owner dismisses the ones that
-- are not wanted, and nothing is ever added to the catalogue by the model.
--
-- The views are `security invoker`: the Row Level Security of the tables below
-- them still decides what a user sees.

-- The suggestions of the language model -----------------------------------------
create table public.product_ideas (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  -- The name of the suggested product.
  title text not null,
  -- Why the model suggests it, in plain language.
  reason text not null,
  -- The category of the suggestion, when the model gives one.
  category text,
  -- The moment the owner dismissed it. A dismissed idea never comes back.
  dismissed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint product_ideas_title_not_blank check (char_length(btrim(title)) > 0),
  constraint product_ideas_reason_not_blank check (char_length(btrim(reason)) > 0)
);

create index product_ideas_business_idx on public.product_ideas (business_id);
create index product_ideas_dismissed_idx on public.product_ideas (business_id, dismissed_at);

-- The same idea is never stored twice for a business.
create unique index product_ideas_business_title_unique
  on public.product_ideas (business_id, lower(title));

-- The views of the analytics ----------------------------------------------------

-- The sales of the business, with the variant and the product they belong to.
-- The price and the cost are the current ones: the database does not keep the
-- price of the day of a sale.
create or replace view public.sales_movements
with (security_invoker = true)
as
select
  m.id,
  m.business_id,
  m.variant_id,
  m.batch_id,
  m.created_at,
  m.qty,
  v.sku,
  v.size,
  v.colour,
  v.cost,
  v.price,
  p.id as product_id,
  p.name as product_name,
  p.category
from public.stock_movements m
join public.variants v on v.id = m.variant_id
join public.products p on p.id = v.product_id
where m.type = 'sell';

-- The last movement of every batch: the dead stock is what never moved.
create or replace view public.batch_last_movement
with (security_invoker = true)
as
select
  b.id as batch_id,
  b.business_id,
  b.variant_id,
  max(m.created_at) as last_movement_at,
  count(m.id) as movement_count
from public.batches b
left join public.stock_movements m on m.batch_id = b.id
group by b.id, b.business_id, b.variant_id;

-- Row Level Security ------------------------------------------------------------
alter table public.product_ideas enable row level security;

-- A member reads the suggestions of the business.
create policy product_ideas_select on public.product_ideas
  for select to authenticated
  using (public.is_business_member(business_id));

-- A member may ask for suggestions: the Edge Function writes with the token of
-- the signed in user.
create policy product_ideas_insert on public.product_ideas
  for insert to authenticated
  with check (public.is_business_member(business_id));

-- Only an owner dismisses a suggestion.
create policy product_ideas_update on public.product_ideas
  for update to authenticated
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- Only an owner removes a suggestion.
create policy product_ideas_delete on public.product_ideas
  for delete to authenticated
  using (public.is_business_owner(business_id));

grant select, insert, update, delete on public.product_ideas to authenticated;

grant select on public.sales_movements to authenticated;
grant select on public.batch_last_movement to authenticated;
