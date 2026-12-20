-- =====================================================================
-- キャンプ場の提案：受注した人も、キャンプ場アンケートに候補を出せる
-- - 追加：受注した人（キャンプ場が決まる前、クリアする前）。誰が出したかを created_by に残す
-- - 削除：提案した本人か依頼主
-- - 候補は 10 個まで（これまでは 5 つ）
-- =====================================================================

alter table public.campsite_candidates
  add column created_by uuid references public.profiles (id) on delete set null default auth.uid();

-- これまでの候補は依頼主が出したもの
update public.campsite_candidates c
set created_by = qm.user_id
from public.quest_members qm
where qm.quest_id = c.quest_id and qm.role = 'leader' and c.created_by is null;

drop policy if exists "campsite_candidates_insert_leader" on public.campsite_candidates;
create policy "campsite_candidates_insert_member" on public.campsite_candidates
  for insert to authenticated
  with check (
    public.is_quest_member(quest_id)
    and created_by = (select auth.uid())
    and exists (
      select 1 from public.quests q
      where q.id = quest_id and q.campsite_candidate_id is null and q.status <> 'cleared'
    )
  );

drop policy if exists "campsite_candidates_delete_leader" on public.campsite_candidates;
create policy "campsite_candidates_delete_owner_or_leader" on public.campsite_candidates
  for delete to authenticated
  using (
    public.is_quest_leader(quest_id)
    or (public.is_quest_member(quest_id) and created_by = (select auth.uid()))
  );

-- 候補は 10 個まで
create or replace function public.limit_campsite_candidates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.campsite_candidates where quest_id = new.quest_id) >= 10 then
    raise exception 'キャンプ場の候補は10個までです' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.limit_campsite_candidates() from public, anon, authenticated;
