-- MawjaFlow — Phase 3, migration 7: the lock of a sticker.
--
-- A sticker can be locked: the app never writes over it again. The physical
-- lock (the NDEF lock bits of the tag) is done by the phone, this column is
-- the decision of the user: it is what the app reads before writing.

alter table public.tags
  add column locked_at timestamptz;

create index tags_locked_idx on public.tags (business_id, locked_at);

-- A locked sticker keeps its content.
-- Only the unlock (locked_at becomes null) is allowed, every other change is
-- refused, even for the owner of the business.
create or replace function public.protect_locked_tag()
returns trigger
language plpgsql
as $$
begin
  if old.locked_at is null then
    return new;
  end if;

  -- The unlock is always allowed.
  if new.locked_at is null then
    return new;
  end if;

  if new.uid is distinct from old.uid
     or new.short_id is distinct from old.short_id
     or new.tag_url is distinct from old.tag_url
     or new.variant_id is distinct from old.variant_id
     or new.batch_id is distinct from old.batch_id
     or new.status is distinct from old.status
  then
    raise exception 'the sticker % is locked', old.short_id
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger tags_protect_locked
before update on public.tags
for each row execute function public.protect_locked_tag();

-- The RLS of the tags is not changed: a member of the business reads and
-- writes the stickers of that business, an owner manages the members.
