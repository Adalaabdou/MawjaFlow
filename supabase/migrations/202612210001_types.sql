-- MawjaFlow — Phase 1, migration 1: enums and shared trigger functions.
--
-- Tenant model: one business per tenant. Every tenant table carries `business_id`
-- and Row Level Security filters every statement by the caller's membership.
--
-- Quantity conventions (used by stock_movements and batches):
--   receive  qty is the received amount, the batch grows by qty
--   sell     qty is the sold amount, the batch shrinks by qty
--   adjust   qty is a signed delta, the batch changes by qty
--   count    qty is the counted absolute amount, the batch is set to qty

-- Member role inside a business.
create type public.member_role as enum ('owner', 'staff');

-- Kind of stock movement.
create type public.movement_type as enum ('receive', 'sell', 'adjust', 'count');

-- State of a NFC sticker.
create type public.tag_status as enum ('empty', 'assigned', 'retired');

-- Kind of storage place.
create type public.location_kind as enum ('shop', 'warehouse', 'other');

-- Keeps `updated_at` honest.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- The creator of a business is always the caller, never a value sent by the client.
-- The seed inserts businesses as the table owner (no JWT), so the value is kept then.
create or replace function public.set_business_creator()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;
