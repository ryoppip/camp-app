-- クエストの削除：依頼主に加えて、ギルドのオーナーもできるようにする
-- - 日程・回答・キャンプ場・持ち物・レシピ・思い出などは、外部キーの on delete cascade で一緒に消える
-- - 写真のファイル（Storage）はアプリが先に消す。そのため、オーナーも写真のファイルを消せるようにする

create or replace function public.can_delete_quest(p_quest_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.quests q
    where q.id = p_quest_id
      and (public.is_quest_leader(q.id) or public.is_guild_owner(q.guild_id))
  );
$$;

revoke execute on function public.can_delete_quest(uuid) from public, anon;
grant execute on function public.can_delete_quest(uuid) to authenticated;

drop policy "quests_delete_leader" on public.quests;
create policy "quests_delete_leader_or_owner" on public.quests
  for delete to authenticated
  using (public.can_delete_quest(id));

drop policy "quest_photos_storage_delete" on storage.objects;
create policy "quest_photos_storage_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'quest-photos'
    and (
      owner_id = auth.uid()::text
      or public.is_quest_leader(public.photo_quest_id(name))
      or public.can_delete_quest(public.photo_quest_id(name))
    )
  );
