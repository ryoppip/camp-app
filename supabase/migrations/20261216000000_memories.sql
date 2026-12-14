-- Phase 4：思い出（写真とひとこと）
-- - 写真は Storage の非公開バケット quest-photos に「<クエストID>/<ファイル名>」で置く
--   （ブラウザで長い辺 1600px の JPEG と、一覧用の 480px の JPEG に縮めてから送る）
-- - 見るのはギルドのメンバー、投稿は受注した人、削除は投稿した人か依頼主

-- ---------------------------------------------------------------------
-- 写真
-- ---------------------------------------------------------------------
create table public.quest_photos (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests (id) on delete cascade,
  path text not null unique check (char_length(path) <= 200),
  thumb_path text not null check (char_length(thumb_path) <= 200),
  width integer not null check (width between 1 and 4000),
  height integer not null check (height between 1 and 4000),
  caption text check (caption is null or char_length(caption) <= 100),
  uploaded_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  -- ファイルはそのクエストのフォルダの中だけ
  check (path like quest_id::text || '/%' and thumb_path like quest_id::text || '/%')
);

create index quest_photos_quest_id_idx on public.quest_photos (quest_id, created_at);

-- 1 つのクエストの写真は 300 枚まで
create or replace function public.limit_quest_photos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.quest_photos where quest_id = new.quest_id) >= 300 then
    raise exception '写真は1つのクエストに300枚までです' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger quest_photos_limit
  before insert on public.quest_photos
  for each row execute function public.limit_quest_photos();

alter table public.quest_photos enable row level security;

create policy "quest_photos_select_guild_member" on public.quest_photos
  for select to authenticated
  using (public.can_view_quest(quest_id));

create policy "quest_photos_insert_member" on public.quest_photos
  for insert to authenticated
  with check (public.is_quest_member(quest_id) and uploaded_by = auth.uid());

create policy "quest_photos_delete_owner_or_leader" on public.quest_photos
  for delete to authenticated
  using (uploaded_by = auth.uid() or public.is_quest_leader(quest_id));

revoke update on public.quest_photos from authenticated;
grant update (caption) on public.quest_photos to authenticated;

create policy "quest_photos_update_owner" on public.quest_photos
  for update to authenticated
  using (uploaded_by = auth.uid())
  with check (uploaded_by = auth.uid());

-- ---------------------------------------------------------------------
-- ひとこと（記録）
-- ---------------------------------------------------------------------
create table public.memory_notes (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null default auth.uid(),
  body text not null check (char_length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index memory_notes_quest_id_idx on public.memory_notes (quest_id, created_at);

alter table public.memory_notes enable row level security;

create policy "memory_notes_select_guild_member" on public.memory_notes
  for select to authenticated
  using (public.can_view_quest(quest_id));

create policy "memory_notes_insert_member" on public.memory_notes
  for insert to authenticated
  with check (public.is_quest_member(quest_id) and user_id = auth.uid());

create policy "memory_notes_delete_owner_or_leader" on public.memory_notes
  for delete to authenticated
  using (user_id = auth.uid() or public.is_quest_leader(quest_id));

revoke update on public.memory_notes from authenticated;

revoke execute on function public.limit_quest_photos() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Storage：非公開バケット（1 ファイル 5MB まで、JPEG だけ）
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('quest-photos', 'quest-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg'];

-- パスの最初のフォルダ（クエスト ID）を取り出す。形が違えば null
create or replace function public.photo_quest_id(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then split_part(p_name, '/', 1)::uuid
  end;
$$;

create policy "quest_photos_storage_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'quest-photos' and public.can_view_quest(public.photo_quest_id(name)));

create policy "quest_photos_storage_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'quest-photos' and public.is_quest_member(public.photo_quest_id(name)));

create policy "quest_photos_storage_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'quest-photos'
    and (owner_id = auth.uid()::text or public.is_quest_leader(public.photo_quest_id(name)))
  );
