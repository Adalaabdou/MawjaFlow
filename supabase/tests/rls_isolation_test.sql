-- MawjaFlow — Row Level Security tests.
--
-- Proves that a member of business A cannot read, insert, update or delete anything
-- that belongs to business B, and that a staff member cannot do the owner only work.
--
-- Run locally (the Supabase CLI has pgTAP available):
--   supabase test db
--
-- On a hosted project, install pgTAP once and run the file directly:
--   psql "$DATABASE_URL" -c 'create extension if not exists pgtap with schema extensions;'
--   psql "$DATABASE_URL" -f supabase/tests/rls_isolation_test.sql
--
-- The whole file runs inside a transaction that is rolled back at the end, so it
-- never leaves data behind.

create extension if not exists pgtap with schema extensions;

begin;

select plan(25);

set local search_path = public, extensions;

-- Fixtures -------------------------------------------------------------------
-- Two owners, each with their own business, plus one staff member in business A.
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated', 'owner-a@test.local', crypt('x', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('22222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated', 'owner-b@test.local', crypt('x', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('33333333-3333-4333-8333-333333333333', 'authenticated', 'authenticated', 'staff-a@test.local', crypt('x', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now());

insert into public.businesses (id, name, slug, created_by)
values
  ('a0000000-0000-4000-8000-000000000001', 'Business A', 'business-a', '11111111-1111-4111-8111-111111111111'),
  ('a0000000-0000-4000-8000-000000000002', 'Business B', 'business-b', '22222222-2222-4222-8222-222222222222');

insert into public.business_members (business_id, user_id, role)
values
  ('a0000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'owner'),
  ('a0000000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222', 'owner'),
  ('a0000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333', 'staff');

insert into public.locations (id, business_id, name)
values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Shop A'),
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', 'Shop B');

insert into public.products (id, business_id, name)
values
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Product A'),
  ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', 'Product B');

insert into public.variants (id, business_id, product_id, sku, price)
values
  ('d0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'SKU-A', 10),
  ('d0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000002', 'SKU-B', 20);

insert into public.batches (id, business_id, variant_id, location_id)
values
  ('e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001'),
  ('e0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002');

insert into public.tags (id, business_id, uid, short_id, variant_id, batch_id, status)
values
  ('f0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', '04:AA:00:00:00:01', 'AAAAAA11', 'd0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'assigned'),
  ('f0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', '04:BB:00:00:00:02', 'BBBBBB22', 'd0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000002', 'assigned');

insert into public.stock_movements (business_id, variant_id, batch_id, location_id, type, qty, user_id)
values
  ('a0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'receive', 10, '11111111-1111-4111-8111-111111111111'),
  ('a0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002', 'receive', 20, '22222222-2222-4222-8222-222222222222');

-- As the owner of business A -------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","email":"owner-a@test.local"}';

select is((select count(*) from public.businesses), 1::bigint, 'A sees exactly one business');
select is((select name from public.businesses), 'Business A', 'A sees their own business');
select is((select count(*) from public.business_members), 2::bigint, 'A sees the two members of their own business');
select is((select count(*) from public.products), 1::bigint, 'A sees only their own products');
select is((select count(*) from public.variants), 1::bigint, 'A sees only their own variants');
select is((select count(*) from public.locations), 1::bigint, 'A sees only their own locations');
select is((select count(*) from public.batches), 1::bigint, 'A sees only their own batches');
select is((select count(*) from public.tags), 1::bigint, 'A sees only their own tags');
select is((select count(*) from public.stock_movements), 1::bigint, 'A sees only their own movements');
select is((select count(*) from public.products where business_id = 'a0000000-0000-4000-8000-000000000002'), 0::bigint, 'A cannot read the products of business B');
select is((select count(*) from public.tags where uid = '04:BB:00:00:00:02'), 0::bigint, 'the sticker of business B is invisible to A');
select is((select count(*) from public.variants where sku = 'SKU-B'), 0::bigint, 'the variant of business B is invisible to A');

-- Writes into business B are refused.
-- The four argument form of throws_ok is used on purpose: the third argument is the
-- expected error message, and NULL means "any message", which leaves the fourth
-- argument free for the description of the test.
select throws_ok(
  $sql$ insert into public.products (business_id, name) values ('a0000000-0000-4000-8000-000000000002', 'Intruder product') $sql$,
  '42501',
  null,
  'inserting a product for business B is blocked'
);
select throws_ok(
  $sql$ insert into public.variants (business_id, product_id, sku) values ('a0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000002', 'INTRUDER') $sql$,
  '42501',
  null,
  'inserting a variant for business B is blocked'
);
select throws_ok(
  $sql$ insert into public.stock_movements (business_id, variant_id, batch_id, type, qty, user_id) values ('a0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000002', 'sell', 1, '11111111-1111-4111-8111-111111111111') $sql$,
  '42501',
  null,
  'inserting a movement for business B is blocked'
);

-- Update and delete of a row of business B are silently filtered out.
update public.products set name = 'hijacked' where id = 'c0000000-0000-4000-8000-000000000002';
delete from public.products where id = 'c0000000-0000-4000-8000-000000000002';
delete from public.businesses where id = 'a0000000-0000-4000-8000-000000000002';

reset role;

select is((select name from public.products where id = 'c0000000-0000-4000-8000-000000000002'), 'Product B', 'A could not modify the product of business B');
select is((select count(*) from public.products), 2::bigint, 'A neither added nor removed a product');

-- As the owner of business B -------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","email":"owner-b@test.local"}';

select is((select count(*) from public.businesses), 1::bigint, 'B sees exactly one business');
select is((select count(*) from public.products), 1::bigint, 'B sees only their own products');
select is((select count(*) from public.products where business_id = 'a0000000-0000-4000-8000-000000000001'), 0::bigint, 'B cannot read the products of business A');
select throws_ok(
  $sql$ insert into public.products (business_id, name) values ('a0000000-0000-4000-8000-000000000001', 'Intruder product') $sql$,
  '42501',
  null,
  'inserting a product for business A is blocked'
);

reset role;

-- As a staff member of business A -------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated","email":"staff-a@test.local"}';

select is((select count(*) from public.products), 1::bigint, 'the staff member works in the business of their employer');
select throws_ok(
  $sql$ insert into public.business_members (business_id, user_id, role) values ('a0000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333', 'owner') $sql$,
  '42501',
  null,
  'a staff member cannot add a member'
);

delete from public.businesses where id = 'a0000000-0000-4000-8000-000000000001';

reset role;

select is((select count(*) from public.businesses where id = 'a0000000-0000-4000-8000-000000000001'), 1::bigint, 'a staff member cannot delete the business');

-- The data model itself refuses a link between two businesses ---------------
select throws_ok(
  $sql$ insert into public.variants (business_id, product_id, sku) values ('a0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000002', 'CROSS-TENANT') $sql$,
  '23503',
  null,
  'a variant cannot point at the product of another business'
);

select * from finish();

rollback;
