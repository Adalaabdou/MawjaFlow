-- MawjaFlow — demo seed data.
--
-- Creates a demo account and one demo business with a small catalogue.
--
--   login:  demo@mawjaflow.app
--   password: demo1234
--
-- `supabase db reset` runs this file after the migrations.
-- On a hosted project, run it once with:
--   psql "$DATABASE_URL" -f supabase/seed.sql

-- Demo user ------------------------------------------------------------------
insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values (
  'd3a00000-0000-4000-8000-000000000001',
  'authenticated',
  'authenticated',
  'demo@mawjaflow.app',
  crypt('demo1234', gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}',
  '{"name":"Demo Owner"}',
  now(),
  now()
)
on conflict (id) do nothing;

-- The identity row is what makes the password login work.
insert into auth.identities (
  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
)
select
  u.id, u.id, u.id::text,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  'email', now(), now(), now()
from auth.users u
where u.email = 'demo@mawjaflow.app'
on conflict do nothing;

-- Demo business --------------------------------------------------------------
insert into public.businesses (id, name, slug, currency, created_by)
values (
  'b1200000-0000-4000-8000-000000000001',
  'Épicerie Le Palmier',
  'epicerie-le-palmier',
  'TND',
  'd3a00000-0000-4000-8000-000000000001'
)
on conflict (id) do nothing;

insert into public.business_members (id, business_id, user_id, role)
values (
  'b1200000-0000-4000-8000-0000000000a1',
  'b1200000-0000-4000-8000-000000000001',
  'd3a00000-0000-4000-8000-000000000001',
  'owner'
)
on conflict (id) do nothing;

-- Locations ------------------------------------------------------------------
insert into public.locations (id, business_id, name, kind)
values
  ('c1200000-0000-4000-8000-000000000001', 'b1200000-0000-4000-8000-000000000001', 'Magasin centre', 'shop'),
  ('c1200000-0000-4000-8000-000000000002', 'b1200000-0000-4000-8000-000000000001', 'Entrepôt Sfax', 'warehouse')
on conflict (id) do nothing;

-- Products -------------------------------------------------------------------
insert into public.products (id, business_id, name, category, description, source_domain)
values
  ('d1200000-0000-4000-8000-000000000001', 'b1200000-0000-4000-8000-000000000001', 'Huile d''olive extra vierge', 'Épicerie', 'Huile d''olive extra vierge, première pression à froid.', 'epicerie-demo.test'),
  ('d1200000-0000-4000-8000-000000000002', 'b1200000-0000-4000-8000-000000000001', 'Thé aux amandes', 'Boissons', 'Thé aux amandes, sachets de 20g.', 'epicerie-demo.test'),
  ('d1200000-0000-4000-8000-000000000003', 'b1200000-0000-4000-8000-000000000001', 'Semoule de couscous', 'Épicerie', 'Semoule de couscous fine, sac de 1kg ou 5kg.', 'epicerie-demo.test'),
  ('d1200000-0000-4000-8000-000000000004', 'b1200000-0000-4000-8000-000000000001', 'Lait entier', 'Frais', 'Lait de vache entier, chaîne du froid.', 'epicerie-demo.test')
on conflict (id) do nothing;

-- Variants -------------------------------------------------------------------
insert into public.variants (id, business_id, product_id, sku, size, colour, cost, price)
values
  ('e1200000-0000-4000-8000-000000000001', 'b1200000-0000-4000-8000-000000000001', 'd1200000-0000-4000-8000-000000000001', 'HUILE-1L', '1L', null, 12.500, 18.900),
  ('e1200000-0000-4000-8000-000000000002', 'b1200000-0000-4000-8000-000000000001', 'd1200000-0000-4000-8000-000000000001', 'HUILE-5L', '5L', null, 58.000, 85.000),
  ('e1200000-0000-4000-8000-000000000003', 'b1200000-0000-4000-8000-000000000001', 'd1200000-0000-4000-8000-000000000002', 'THE-200', '200g', null, 3.200, 5.000),
  ('e1200000-0000-4000-8000-000000000004', 'b1200000-0000-4000-8000-000000000001', 'd1200000-0000-4000-8000-000000000002', 'THE-400', '400g', null, 6.000, 9.500),
  ('e1200000-0000-4000-8000-000000000005', 'b1200000-0000-4000-8000-000000000001', 'd1200000-0000-4000-8000-000000000003', 'SEMOULE-1KG', '1kg', null, 2.100, 3.500),
  ('e1200000-0000-4000-8000-000000000006', 'b1200000-0000-4000-8000-000000000001', 'd1200000-0000-4000-8000-000000000003', 'SEMOULE-5KG', '5kg', null, 9.500, 15.000),
  ('e1200000-0000-4000-8000-000000000007', 'b1200000-0000-4000-8000-000000000001', 'd1200000-0000-4000-8000-000000000004', 'LAIT-1L', '1L', null, 1.150, 1.800)
on conflict (id) do nothing;

-- Batches --------------------------------------------------------------------
-- Quantities start at zero, the movements below fill them through the trigger.
insert into public.batches (id, business_id, variant_id, location_id, lot_code, qty, expiry_date)
values
  ('a1200000-0000-4000-8000-000000000001', 'b1200000-0000-4000-8000-000000000001', 'e1200000-0000-4000-8000-000000000001', 'c1200000-0000-4000-8000-000000000001', 'HUILE-2409', 0, '2026-09-30'),
  ('a1200000-0000-4000-8000-000000000002', 'b1200000-0000-4000-8000-000000000001', 'e1200000-0000-4000-8000-000000000002', 'c1200000-0000-4000-8000-000000000002', 'HUILE-5L-2409', 0, '2026-09-30'),
  ('a1200000-0000-4000-8000-000000000003', 'b1200000-0000-4000-8000-000000000001', 'e1200000-0000-4000-8000-000000000003', 'c1200000-0000-4000-8000-000000000001', 'THE-2406', 0, '2027-03-31'),
  ('a1200000-0000-4000-8000-000000000004', 'b1200000-0000-4000-8000-000000000001', 'e1200000-0000-4000-8000-000000000004', 'c1200000-0000-4000-8000-000000000001', 'SEMOULE-2412', 0, '2027-01-31'),
  ('a1200000-0000-4000-8000-000000000005', 'b1200000-0000-4000-8000-000000000001', 'e1200000-0000-4000-8000-000000000007', 'c1200000-0000-4000-8000-000000000001', 'LAIT-2418', 0, '2026-12-28')
on conflict (id) do nothing;

-- Stock movements ------------------------------------------------------------
-- The trigger updates batches.qty, so the stock ends up consistent.
insert into public.stock_movements (id, business_id, variant_id, batch_id, location_id, type, qty, user_id, note, created_at)
values
  ('f1200000-0000-4000-8000-000000000001', 'b1200000-0000-4000-8000-000000000001', 'e1200000-0000-4000-8000-000000000001', 'a1200000-0000-4000-8000-000000000001', 'c1200000-0000-4000-8000-000000000001', 'receive', 24, 'd3a00000-0000-4000-8000-000000000001', 'Réception fournisseur', now() - interval '5 days'),
  ('f1200000-0000-4000-8000-000000000002', 'b1200000-0000-4000-8000-000000000001', 'e1200000-0000-4000-8000-000000000002', 'a1200000-0000-4000-8000-000000000002', 'c1200000-0000-4000-8000-000000000002', 'receive', 12, 'd3a00000-0000-4000-8000-000000000001', 'Réception fournisseur', now() - interval '5 days'),
  ('f1200000-0000-4000-8000-000000000003', 'b1200000-0000-4000-8000-000000000001', 'e1200000-0000-4000-8000-000000000003', 'a1200000-0000-4000-8000-000000000003', 'c1200000-0000-4000-8000-000000000001', 'receive', 40, 'd3a00000-0000-4000-8000-000000000001', 'Réception fournisseur', now() - interval '4 days'),
  ('f1200000-0000-4000-8000-000000000004', 'b1200000-0000-4000-8000-000000000001', 'e1200000-0000-4000-8000-000000000004', 'a1200000-0000-4000-8000-000000000004', 'c1200000-0000-4000-8000-000000000001', 'receive', 30, 'd3a00000-0000-4000-8000-000000000001', 'Réception fournisseur', now() - interval '3 days'),
  ('f1200000-0000-4000-8000-000000000005', 'b1200000-0000-4000-8000-000000000001', 'e1200000-0000-4000-8000-000000000001', 'a1200000-0000-4000-8000-000000000001', 'c1200000-0000-4000-8000-000000000001', 'sell', 3, 'd3a00000-0000-4000-8000-000000000001', 'Vente comptoir', now() - interval '2 days'),
  ('f1200000-0000-4000-8000-000000000006', 'b1200000-0000-4000-8000-000000000001', 'e1200000-0000-4000-8000-000000000003', 'a1200000-0000-4000-8000-000000000003', 'c1200000-0000-4000-8000-000000000001', 'sell', 7, 'd3a00000-0000-4000-8000-000000000001', 'Vente comptoir', now() - interval '1 day'),
  ('f1200000-0000-4000-8000-000000000007', 'b1200000-0000-4000-8000-000000000001', 'e1200000-0000-4000-8000-000000000007', 'a1200000-0000-4000-8000-000000000005', 'c1200000-0000-4000-8000-000000000001', 'receive', 18, 'd3a00000-0000-4000-8000-000000000001', 'Réception fournisseur', now() - interval '2 days')
on conflict (id) do nothing;

-- Stickers -------------------------------------------------------------------
insert into public.tags (id, business_id, uid, short_id, tag_url, variant_id, batch_id, status, written_at)
values
  ('91120000-0000-4000-8000-000000000001', 'b1200000-0000-4000-8000-000000000001', '04:A1:B2:C3:D4:E5:F6', '9F3A2B7C', 'https://mawjaflow.app/t/9F3A2B7C', 'e1200000-0000-4000-8000-000000000001', 'a1200000-0000-4000-8000-000000000001', 'assigned', now() - interval '4 days'),
  ('91120000-0000-4000-8000-000000000002', 'b1200000-0000-4000-8000-000000000001', '04:A1:B2:C3:D4:E5:F7', '7C1D4E90', 'https://mawjaflow.app/t/7C1D4E90', 'e1200000-0000-4000-8000-000000000003', 'a1200000-0000-4000-8000-000000000003', 'assigned', now() - interval '3 days'),
  ('91120000-0000-4000-8000-000000000003', 'b1200000-0000-4000-8000-000000000001', '04:A1:B2:C3:D4:E5:F8', '2B8D5A13', 'https://mawjaflow.app/t/2B8D5A13', null, null, 'empty', null)
on conflict (id) do nothing;
