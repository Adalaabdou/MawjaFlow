-- MawjaFlow — Phase 1, migration 2: tenancy (businesses and members).

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text,
  currency text not null default 'TND',
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint businesses_name_not_blank check (char_length(btrim(name)) > 0),
  constraint businesses_slug_format check (slug is null or slug ~ '^[a-z0-9][a-z0-9-]{1,62}$')
);

create table public.business_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'staff',
  created_at timestamptz not null default now(),
  constraint business_members_unique unique (business_id, user_id)
);

create index business_members_user_idx on public.business_members (user_id);
create index business_members_business_idx on public.business_members (business_id);

-- Keep updated_at in sync.
create trigger businesses_set_updated_at
before update on public.businesses
for each row execute function public.set_updated_at();

create trigger business_members_set_updated_at
before update on public.business_members
for each row execute function public.set_updated_at();

-- The creator is the signed in user, the client cannot choose it.
create trigger businesses_set_creator
before insert on public.businesses
for each row execute function public.set_business_creator();
