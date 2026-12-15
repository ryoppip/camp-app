-- 持ち物の担当を複数人にする
-- - 担当者は quest_item_assignees に 1 人 1 行で持つ（持ち物 × 人）
-- - 担当にできるのはクエストを受注している人だけ。「個人の持ち物」には担当を付けない
-- - 受注した人は誰でも担当を付け外しできる（自分以外も）
-- - 受注を取り消すと、その人の担当は外れる
-- - 準備済みのチェックはなくした。quest_items.assignee_id / is_done は使わない（今ある担当はこの表へ移す）

create table public.quest_item_assignees (
  item_id uuid not null references public.quest_items (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- RLS と受注の取り消しで使う。追加するときに持ち物から入れる
  quest_id uuid not null references public.quests (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (item_id, user_id)
);

create index quest_item_assignees_quest_id_idx on public.quest_item_assignees (quest_id);

create or replace function public.check_quest_item_assignee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.quest_items%rowtype;
begin
  select * into v_item from public.quest_items where id = new.item_id;
  if not found then
    raise exception '持ち物が見つかりません' using errcode = 'P0001';
  end if;
  if v_item.category = '個人の持ち物' then
    raise exception '個人の持ち物は各自で用意するので、担当は付けられません' using errcode = 'P0001';
  end if;
  new.quest_id := v_item.quest_id;
  if not exists (
    select 1 from public.quest_members
    where quest_id = new.quest_id and user_id = new.user_id
  ) then
    raise exception '担当にできるのは、このクエストに参加している人だけです' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger quest_item_assignees_check
  before insert on public.quest_item_assignees
  for each row execute function public.check_quest_item_assignee();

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
  delete from public.quest_item_assignees
  where quest_id = old.quest_id and user_id = old.user_id;
  return old;
end;
$$;

-- 今ある担当を移す（個人の持ち物は除く）
insert into public.quest_item_assignees (item_id, user_id, quest_id)
select i.id, i.assignee_id, i.quest_id
from public.quest_items i
where i.assignee_id is not null
  and i.category <> '個人の持ち物'
  and exists (
    select 1 from public.quest_members m
    where m.quest_id = i.quest_id and m.user_id = i.assignee_id
  )
on conflict do nothing;

alter table public.quest_item_assignees enable row level security;

-- 見る：ギルドのメンバー
create policy "quest_item_assignees_select_guild_member" on public.quest_item_assignees
  for select to authenticated
  using (public.can_view_quest(quest_id));

-- 付ける・外す：受注した人
create policy "quest_item_assignees_insert_member" on public.quest_item_assignees
  for insert to authenticated
  with check (public.is_quest_member(quest_id));

create policy "quest_item_assignees_delete_member" on public.quest_item_assignees
  for delete to authenticated
  using (public.is_quest_member(quest_id));

revoke all on public.quest_item_assignees from anon, authenticated;
grant select, delete on public.quest_item_assignees to authenticated;
grant insert (item_id, user_id) on public.quest_item_assignees to authenticated;

revoke execute on function public.check_quest_item_assignee() from public, anon, authenticated;
