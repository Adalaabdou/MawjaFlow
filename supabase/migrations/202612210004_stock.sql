-- MawjaFlow — Phase 1, migration 4: stock (batches, tags, movements).
--
-- `batches.qty` is the current quantity of a batch and is maintained by the
-- `stock_movements` trigger. `stock_movements` is the source of truth and is
-- append only: there is no update or delete policy for it, so the history that the
-- accountant export relies on cannot be edited.

create table public.batches (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  variant_id uuid not null,
  location_id uuid,
  -- Lot or batch code printed on the packaging.
  lot_code text,
  qty numeric(12, 3) not null default 0,
  expiry_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Stock cannot go negative: a movement that would break this is rejected.
  constraint batches_qty_not_negative check (qty >= 0),
  constraint batches_variant_fk foreign key (variant_id, business_id)
    references public.variants (id, business_id) on delete cascade,
  constraint batches_location_fk foreign key (location_id, business_id)
    references public.locations (id, business_id) on delete restrict,
  constraint batches_id_business_unique unique (id, business_id)
);

create index batches_business_idx on public.batches (business_id);
create index batches_variant_idx on public.batches (variant_id);
create index batches_expiry_idx on public.batches (business_id, expiry_date);
create index batches_location_idx on public.batches (location_id);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  -- Hardware identifier of the sticker. It is the key of the tag and unique
  -- worldwide: a sticker belongs to one business only.
  uid text not null,
  -- Short id used in the public URL (mawjaflow.app/t/<short_id>).
  short_id text not null,
  -- The exact payload written on the sticker.
  tag_url text,
  variant_id uuid,
  batch_id uuid,
  status public.tag_status not null default 'empty',
  written_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tags_uid_not_blank check (char_length(btrim(uid)) > 0),
  constraint tags_uid_unique unique (uid),
  constraint tags_short_id_unique unique (short_id),
  -- An assigned tag always points at a variant and a batch.
  constraint tags_assigned_has_variant check (status <> 'assigned' or variant_id is not null),
  constraint tags_assigned_has_batch check (status <> 'assigned' or batch_id is not null),
  constraint tags_variant_fk foreign key (variant_id, business_id)
    references public.variants (id, business_id) on delete restrict,
  constraint tags_batch_fk foreign key (batch_id, business_id)
    references public.batches (id, business_id) on delete restrict,
  constraint tags_id_business_unique unique (id, business_id)
);

create index tags_business_idx on public.tags (business_id);
create index tags_status_idx on public.tags (business_id, status);
create index tags_variant_idx on public.tags (variant_id);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  variant_id uuid not null,
  batch_id uuid not null,
  location_id uuid,
  type public.movement_type not null,
  qty numeric(12, 3) not null,
  -- Who performed the movement.
  user_id uuid not null references auth.users (id) on delete restrict,
  note text,
  created_at timestamptz not null default now(),
  constraint stock_movements_qty_check check (
    (type in ('receive', 'sell') and qty > 0)
    or (type = 'count' and qty >= 0)
    or type = 'adjust'
  ),
  constraint stock_movements_variant_fk foreign key (variant_id, business_id)
    references public.variants (id, business_id) on delete restrict,
  constraint stock_movements_batch_fk foreign key (batch_id, business_id)
    references public.batches (id, business_id) on delete restrict,
  constraint stock_movements_location_fk foreign key (location_id, business_id)
    references public.locations (id, business_id) on delete restrict,
  constraint stock_movements_id_business_unique unique (id, business_id)
);

create index stock_movements_business_idx on public.stock_movements (business_id);
create index stock_movements_variant_idx on public.stock_movements (variant_id);
create index stock_movements_batch_idx on public.stock_movements (batch_id);
create index stock_movements_created_idx on public.stock_movements (business_id, created_at desc);
create index stock_movements_user_idx on public.stock_movements (user_id);

create trigger batches_set_updated_at
before update on public.batches
for each row execute function public.set_updated_at();

create trigger tags_set_updated_at
before update on public.tags
for each row execute function public.set_updated_at();

-- Effect of a movement on the quantity of its batch.
create or replace function public.stock_delta(
  p_movement_type public.movement_type,
  p_qty numeric,
  p_current_qty numeric
)
returns numeric
language sql
immutable
as $$
  select case p_movement_type
    when 'receive' then p_qty
    when 'sell' then -p_qty
    when 'adjust' then p_qty
    when 'count' then p_qty - p_current_qty
    else 0
  end;
$$;

-- Keeps batches.qty in sync with the movement log.
create or replace function public.apply_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  current_qty numeric;
  delta numeric;
begin
  select qty into current_qty from public.batches where id = new.batch_id;
  delta := public.stock_delta(new.type, new.qty, coalesce(current_qty, 0));

  update public.batches
     set qty = qty + delta
   where id = new.batch_id;

  return new;
end;
$$;

create trigger stock_movements_apply
after insert on public.stock_movements
for each row execute function public.apply_stock_movement();
