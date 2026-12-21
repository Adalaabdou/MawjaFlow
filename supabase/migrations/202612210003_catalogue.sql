-- MawjaFlow — Phase 1, migration 3: catalogue (products, variants, locations).
--
-- Every child row carries `business_id` and references its parent with a composite
-- foreign key (parent_id, business_id). That makes a cross tenant reference
-- impossible at the database level, independently of Row Level Security.

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  category text,
  description text,
  image_url text,
  -- Where the product came from when it was imported from a website.
  source_domain text,
  source_url text,
  external_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_name_not_blank check (char_length(btrim(name)) > 0),
  constraint products_id_business_unique unique (id, business_id)
);

create index products_business_idx on public.products (business_id);
create index products_business_name_idx on public.products (business_id, name);
create index products_external_ref_idx on public.products (business_id, external_ref);

create table public.variants (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  product_id uuid not null,
  sku text not null,
  size text,
  colour text,
  -- Purchase cost and selling price in the business currency.
  cost numeric(12, 3) not null default 0,
  price numeric(12, 3) not null default 0,
  barcode text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint variants_cost_not_negative check (cost >= 0),
  constraint variants_price_not_negative check (price >= 0),
  constraint variants_sku_not_blank check (char_length(btrim(sku)) > 0),
  constraint variants_sku_unique unique (business_id, sku),
  constraint variants_product_fk foreign key (product_id, business_id)
    references public.products (id, business_id) on delete cascade,
  constraint variants_id_business_unique unique (id, business_id)
);

create index variants_business_idx on public.variants (business_id);
create index variants_product_idx on public.variants (product_id);
create index variants_barcode_idx on public.variants (business_id, barcode);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  kind public.location_kind not null default 'shop',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint locations_name_not_blank check (char_length(btrim(name)) > 0),
  constraint locations_id_business_unique unique (id, business_id)
);

create index locations_business_idx on public.locations (business_id);

create trigger products_set_updated_at
before update on public.products
for each row execute function public.set_updated_at();

create trigger variants_set_updated_at
before update on public.variants
for each row execute function public.set_updated_at();

create trigger locations_set_updated_at
before update on public.locations
for each row execute function public.set_updated_at();
