-- 思い出をギルドに残す
-- - クエストを削除しても、思い出（写真とひとこと）はギルドに残す（ギルドを削除したときだけ消える）
-- - 写真とひとことにギルドを持たせ、見る権限は「そのギルドのメンバー」にする
-- - クエストを削除するとき、思い出があれば題名と日程を memory_albums に残す（ギルドの思い出で表示する）
-- - 削除は、投稿した人・依頼主・ギルドのオーナー

-- ---------------------------------------------------------------------
-- 写真とひとことにギルドを持たせ、クエストを消しても残るようにする
-- ---------------------------------------------------------------------
alter table public.quest_photos
  add column guild_id uuid references public.guilds (id) on delete cascade;
alter table public.memory_notes
  add column guild_id uuid references public.guilds (id) on delete cascade;

update public.quest_photos p set guild_id = q.guild_id from public.quests q where q.id = p.quest_id;
update public.memory_notes n set guild_id = q.guild_id from public.quests q where q.id = n.quest_id;

alter table public.quest_photos alter column guild_id set not null;
alter table public.memory_notes alter column guild_id set not null;

create index quest_photos_guild_id_idx on public.quest_photos (guild_id, created_at);
create index memory_notes_guild_id_idx on public.memory_notes (guild_id, created_at);

-- クエストを消しても行は残す（quest_id は「どのクエストの思い出か」の印として残る）
alter table public.quest_photos drop constraint quest_photos_quest_id_fkey;
alter table public.memory_notes drop constraint memory_notes_quest_id_fkey;

-- 追加するときに、クエストのギルドを入れる
create or replace function public.set_memory_guild()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select guild_id into new.guild_id from public.quests where id = new.quest_id;
  if new.guild_id is null then
    raise exception 'クエストが見つかりません' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger quest_photos_set_guild
  before insert on public.quest_photos
  for each row execute function public.set_memory_guild();

create trigger memory_notes_set_guild
  before insert on public.memory_notes
  for each row execute function public.set_memory_guild();

-- ---------------------------------------------------------------------
-- 削除したクエストの題名と日程（思い出があるときだけ）
-- ---------------------------------------------------------------------
create table public.memory_albums (
  quest_id uuid primary key,
  guild_id uuid not null references public.guilds (id) on delete cascade,
  title text not null,
  start_date date,
  end_date date,
  deleted_at timestamptz not null default now()
);

create index memory_albums_guild_id_idx on public.memory_albums (guild_id);

create or replace function public.keep_memory_album()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.quest_photos where quest_id = old.id)
    or exists (select 1 from public.memory_notes where quest_id = old.id)
  then
    insert into public.memory_albums (quest_id, guild_id, title, start_date, end_date)
    values (old.id, old.guild_id, old.title, old.start_date, old.end_date)
    on conflict (quest_id) do update
      set title = excluded.title, start_date = excluded.start_date, end_date = excluded.end_date;
  end if;
  return old;
end;
$$;

create trigger quests_keep_memory_album
  before delete on public.quests
  for each row execute function public.keep_memory_album();

alter table public.memory_albums enable row level security;

create policy "memory_albums_select_guild_member" on public.memory_albums
  for select to authenticated
  using (public.is_guild_member(guild_id));

revoke all on public.memory_albums from anon, authenticated;
grant select on public.memory_albums to authenticated;

-- ---------------------------------------------------------------------
-- 権限：見るのはギルドのメンバー、削除は投稿した人・依頼主・ギルドのオーナー
-- ---------------------------------------------------------------------
drop policy "quest_photos_select_guild_member" on public.quest_photos;
create policy "quest_photos_select_guild_member" on public.quest_photos
  for select to authenticated
  using (public.is_guild_member(guild_id));

drop policy "quest_photos_delete_owner_or_leader" on public.quest_photos;
create policy "quest_photos_delete_owner_or_leader" on public.quest_photos
  for delete to authenticated
  using (
    uploaded_by = auth.uid()
    or public.is_quest_leader(quest_id)
    or public.is_guild_owner(guild_id)
  );

drop policy "memory_notes_select_guild_member" on public.memory_notes;
create policy "memory_notes_select_guild_member" on public.memory_notes
  for select to authenticated
  using (public.is_guild_member(guild_id));

drop policy "memory_notes_delete_owner_or_leader" on public.memory_notes;
create policy "memory_notes_delete_owner_or_leader" on public.memory_notes
  for delete to authenticated
  using (
    user_id = auth.uid()
    or public.is_quest_leader(quest_id)
    or public.is_guild_owner(guild_id)
  );

-- Storage のファイル：クエストが消えても、写真の行からギルドをたどる
create or replace function public.can_view_photo_file(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.quest_photos p
    where (p.path = p_name or p.thumb_path = p_name) and public.is_guild_member(p.guild_id)
  );
$$;

create or replace function public.can_delete_photo_file(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.quest_photos p
    where (p.path = p_name or p.thumb_path = p_name)
      and (public.is_quest_leader(p.quest_id) or public.is_guild_owner(p.guild_id))
  );
$$;

revoke execute on function public.can_view_photo_file(text) from public, anon;
revoke execute on function public.can_delete_photo_file(text) from public, anon;
grant execute on function public.can_view_photo_file(text) to authenticated;
grant execute on function public.can_delete_photo_file(text) to authenticated;

drop policy "quest_photos_storage_select" on storage.objects;
create policy "quest_photos_storage_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'quest-photos'
    and (
      public.can_view_quest(public.photo_quest_id(name))
      or public.can_view_photo_file(name)
    )
  );

drop policy "quest_photos_storage_delete" on storage.objects;
create policy "quest_photos_storage_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'quest-photos'
    and (
      owner_id = auth.uid()::text
      or public.is_quest_leader(public.photo_quest_id(name))
      or public.can_delete_quest(public.photo_quest_id(name))
      or public.can_delete_photo_file(name)
    )
  );

revoke execute on function public.set_memory_guild() from public, anon, authenticated;
revoke execute on function public.keep_memory_album() from public, anon, authenticated;
