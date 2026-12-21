-- MawjaFlow — Phase 1, migration 5: Row Level Security.
--
-- Rules:
--   * a user only sees the businesses they are a member of
--   * a user only sees the rows of those businesses
--   * members and owners can work with the catalogue and the stock
--   * only an owner manages the members and the business itself
--   * the movement log is append only
--
-- The helper functions are SECURITY DEFINER: they read `business_members` without
-- triggering its own policies, which keeps the policies free of infinite recursion.

create or replace function public.is_business_member(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.business_members m
    where m.business_id = target_business_id
      and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_business_owner(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.business_members m
    where m.business_id = target_business_id
      and m.user_id = auth.uid()
      and m.role = 'owner'
  );
$$;

-- The user who created the business, before the first membership row exists.
create or replace function public.is_business_creator(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.businesses b
    where b.id = target_business_id
      and b.created_by = auth.uid()
  );
$$;

revoke all on function public.is_business_member(uuid) from public;
revoke all on function public.is_business_owner(uuid) from public;
revoke all on function public.is_business_creator(uuid) from public;
grant execute on function public.is_business_member(uuid) to authenticated;
grant execute on function public.is_business_owner(uuid) to authenticated;
grant execute on function public.is_business_creator(uuid) to authenticated;

alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.products enable row level security;
alter table public.variants enable row level security;
alter table public.locations enable row level security;
alter table public.batches enable row level security;
alter table public.tags enable row level security;
alter table public.stock_movements enable row level security;

-- Businesses -----------------------------------------------------------------
create policy businesses_select on public.businesses
  for select to authenticated
  using (public.is_business_member(id) or public.is_business_creator(id));

create policy businesses_insert on public.businesses
  for insert to authenticated
  with check (created_by = auth.uid());

create policy businesses_update on public.businesses
  for update to authenticated
  using (public.is_business_owner(id))
  with check (public.is_business_owner(id));

create policy businesses_delete on public.businesses
  for delete to authenticated
  using (public.is_business_owner(id));

-- Members --------------------------------------------------------------------
create policy business_members_select on public.business_members
  for select to authenticated
  using (public.is_business_member(business_id));

-- An owner can add anybody, the creator can add themselves as the first owner.
create policy business_members_insert on public.business_members
  for insert to authenticated
  with check (
    public.is_business_owner(business_id)
    or (user_id = auth.uid() and public.is_business_creator(business_id))
  );

create policy business_members_update on public.business_members
  for update to authenticated
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

-- An owner cannot remove themselves, that would leave the business without an owner.
create policy business_members_delete on public.business_members
  for delete to authenticated
  using (public.is_business_owner(business_id) and user_id <> auth.uid());

-- Products -------------------------------------------------------------------
create policy products_select on public.products
  for select to authenticated
  using (public.is_business_member(business_id));

create policy products_insert on public.products
  for insert to authenticated
  with check (public.is_business_member(business_id));

create policy products_update on public.products
  for update to authenticated
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

create policy products_delete on public.products
  for delete to authenticated
  using (public.is_business_member(business_id));

-- Variants -------------------------------------------------------------------
create policy variants_select on public.variants
  for select to authenticated
  using (public.is_business_member(business_id));

create policy variants_insert on public.variants
  for insert to authenticated
  with check (public.is_business_member(business_id));

create policy variants_update on public.variants
  for update to authenticated
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

create policy variants_delete on public.variants
  for delete to authenticated
  using (public.is_business_member(business_id));

-- Locations ------------------------------------------------------------------
create policy locations_select on public.locations
  for select to authenticated
  using (public.is_business_member(business_id));

create policy locations_insert on public.locations
  for insert to authenticated
  with check (public.is_business_member(business_id));

create policy locations_update on public.locations
  for update to authenticated
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

create policy locations_delete on public.locations
  for delete to authenticated
  using (public.is_business_member(business_id));

-- Batches --------------------------------------------------------------------
create policy batches_select on public.batches
  for select to authenticated
  using (public.is_business_member(business_id));

create policy batches_insert on public.batches
  for insert to authenticated
  with check (public.is_business_member(business_id));

create policy batches_update on public.batches
  for update to authenticated
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

create policy batches_delete on public.batches
  for delete to authenticated
  using (public.is_business_member(business_id));

-- Tags -----------------------------------------------------------------------
create policy tags_select on public.tags
  for select to authenticated
  using (public.is_business_member(business_id));

create policy tags_insert on public.tags
  for insert to authenticated
  with check (public.is_business_member(business_id));

create policy tags_update on public.tags
  for update to authenticated
  using (public.is_business_member(business_id))
  with check (public.is_business_member(business_id));

create policy tags_delete on public.tags
  for delete to authenticated
  using (public.is_business_member(business_id));

-- Stock movements -------------------------------------------------------------
-- Append only: there is no update and no delete policy, so the history stays intact.
create policy stock_movements_select on public.stock_movements
  for select to authenticated
  using (public.is_business_member(business_id));

create policy stock_movements_insert on public.stock_movements
  for insert to authenticated
  with check (
    public.is_business_member(business_id)
    and user_id = auth.uid()
  );

-- Grants ---------------------------------------------------------------------
grant select, insert, update, delete on public.businesses to authenticated;
grant select, insert, update, delete on public.business_members to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.variants to authenticated;
grant select, insert, update, delete on public.locations to authenticated;
grant select, insert, update, delete on public.batches to authenticated;
grant select, insert, update, delete on public.tags to authenticated;
grant select, insert on public.stock_movements to authenticated;

grant usage, select on all sequences in schema public to authenticated;

revoke all on public.businesses from anon;
revoke all on public.business_members from anon;
revoke all on public.products from anon;
revoke all on public.variants from anon;
revoke all on public.locations from anon;
revoke all on public.batches from anon;
revoke all on public.tags from anon;
revoke all on public.stock_movements from anon;
