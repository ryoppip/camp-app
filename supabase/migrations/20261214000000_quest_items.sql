-- Phase 3：持ち物・買い出し
-- - クエストごとの持ち物（gear）と買い出し（shopping）のリスト
-- - 受注した人は誰でも追加・編集（担当者・準備済み）できる。削除は追加した人か依頼主
-- - 担当者は、そのクエストを受注している人だけ。受注を取り消すと担当は外れる

create type public.item_kind as enum ('gear', 'shopping');

create table public.quest_items (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests (id) on delete cascade,
  kind public.item_kind not null default 'gear',
  category text not null default 'その他'
    check (char_length(category) between 1 and 20),
  name text not null check (char_length(trim(name)) between 1 and 40),
  quantity text check (quantity is null or char_length(quantity) <= 20),
  assignee_id uuid references public.profiles (id) on delete set null,
  is_done boolean not null default false,
  sort_order integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create index quest_items_quest_id_idx on public.quest_items (quest_id);

-- 担当者はクエストを受注している人だけ。1 つのクエストの項目は 200 件まで
create or replace function public.check_quest_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assignee_id is not null and not exists (
    select 1 from public.quest_members
    where quest_id = new.quest_id and user_id = new.assignee_id
  ) then
    raise exception '担当にできるのは、このクエストに参加している人だけです' using errcode = 'P0001';
  end if;
  if tg_op = 'INSERT' and (
    select count(*) from public.quest_items where quest_id = new.quest_id
  ) >= 200 then
    raise exception '持ち物は200件までです' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and new.assignee_id is distinct from old.assignee_id then
    -- 担当が変わったら準備済みのチェックは外す
    new.is_done := case when new.assignee_id is null then new.is_done else false end;
  end if;
  return new;
end;
$$;

create trigger quest_items_check
  before insert or update on public.quest_items
  for each row execute function public.check_quest_item();

-- 受注を取り消したら（またはアカウントを消したら）、その人の担当を外す
create or replace function public.release_quest_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.quest_items
  set assignee_id = null
  where quest_id = old.quest_id and assignee_id = old.user_id;
  return old;
end;
$$;

create trigger quest_members_release_items
  after delete on public.quest_members
  for each row execute function public.release_quest_items();

alter table public.quest_items enable row level security;

-- 見る：ギルドのメンバー
create policy "quest_items_select_guild_member" on public.quest_items
  for select to authenticated
  using (public.can_view_quest(quest_id));

-- 追加・編集：受注した人
create policy "quest_items_insert_member" on public.quest_items
  for insert to authenticated
  with check (public.is_quest_member(quest_id) and created_by = auth.uid());

create policy "quest_items_update_member" on public.quest_items
  for update to authenticated
  using (public.is_quest_member(quest_id))
  with check (public.is_quest_member(quest_id));

-- 削除：追加した人か依頼主
create policy "quest_items_delete_owner_or_leader" on public.quest_items
  for delete to authenticated
  using (
    public.is_quest_member(quest_id)
    and (created_by = auth.uid() or public.is_quest_leader(quest_id))
  );

-- 編集できる列を限る（quest_id・created_by は変えられない）
revoke update on public.quest_items from authenticated;
grant update (kind, category, name, quantity, assignee_id, is_done, sort_order)
  on public.quest_items to authenticated;

revoke execute on function public.check_quest_item() from public, anon, authenticated;
revoke execute on function public.release_quest_items() from public, anon, authenticated;
