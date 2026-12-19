-- =====================================================================
-- 1. あると便利なもの（クエストごと）
--    - 持ち物・買い出しを削除すると、ここに入る（タップでまた追加できる）
--    - 参加している人は、ここからも削除できる
--    - クエストを作ると、同じギルドの直前のクエストのリストを引き継ぐ（初めてなら決まったもの）
-- 2. デイキャンプ（日帰り）か、キャンプ（泊まり）か
--    - quests.is_day_trip。日帰りなら日程は 1 日（初日 = 最終日）
--    - 日帰りのクエストは、泊まりにしかいらない持ち物（寝袋など）を最初から外す
--      （外したものは「あると便利なもの」に入る）
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. あると便利なもの
-- ---------------------------------------------------------------------
create table public.quest_item_ideas (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests (id) on delete cascade,
  kind public.item_kind not null,
  category text not null check (char_length(category) between 1 and 40),
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (quest_id, kind, name)
);

create index quest_item_ideas_quest_id_idx on public.quest_item_ideas (quest_id);

alter table public.quest_item_ideas enable row level security;

-- 見る：ギルドのメンバー
create policy "quest_item_ideas_select_guild_member" on public.quest_item_ideas
  for select to authenticated
  using (public.can_view_quest(quest_id));

-- 削除：参加している人（追加は DB の関数とトリガーだけ）
create policy "quest_item_ideas_delete_member" on public.quest_item_ideas
  for delete to authenticated
  using (public.is_quest_member(quest_id));

revoke insert, update on public.quest_item_ideas from authenticated;

-- 決まった「あると便利なもの」（そのギルドで初めてのクエスト用）
create or replace function public.default_item_ideas()
returns table (kind public.item_kind, category text, name text)
language sql
immutable
set search_path = ''
as $$
  select (e ->> 0)::public.item_kind, e ->> 1, e ->> 2
  from jsonb_array_elements('[
    ["gear","テント・寝泊まり用品","タープ"],
    ["gear","テント・寝泊まり用品","ヘッドライト"],
    ["gear","調理・食事用品","バーナー"],
    ["gear","調理・食事用品","クッカー"],
    ["gear","その他","軍手"],
    ["shopping","食材","肉"],
    ["shopping","食材","野菜"],
    ["shopping","食材","米・パン"],
    ["shopping","飲み物","飲み物"],
    ["shopping","飲み物","氷"],
    ["shopping","消耗品","紙皿・紙コップ"]
  ]'::jsonb) as t (e);
$$;

-- 持ち物・買い出しを削除したら、あると便利なものに入れる
-- （クエストごと削除されるときは入れない。1 つのクエストに 100 件まで）
create or replace function public.keep_deleted_item_idea()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.quests where id = old.quest_id) then
    return old;
  end if;
  if (select count(*) from public.quest_item_ideas where quest_id = old.quest_id) >= 100 then
    return old;
  end if;
  insert into public.quest_item_ideas (quest_id, kind, category, name)
  values (old.quest_id, old.kind, old.category, old.name)
  on conflict (quest_id, kind, name) do nothing;
  return old;
end;
$$;

create trigger quest_items_keep_idea
  after delete on public.quest_items
  for each row execute function public.keep_deleted_item_idea();

-- クエストを作ったら、あると便利なものを入れる
create or replace function public.add_quest_item_ideas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev uuid;
begin
  select q.id into v_prev
  from public.quests q
  where q.guild_id = new.guild_id
    and q.id <> new.id
    and exists (select 1 from public.quest_item_ideas d where d.quest_id = q.id)
  order by q.created_at desc
  limit 1;

  if v_prev is not null then
    insert into public.quest_item_ideas (quest_id, kind, category, name)
    select new.id, d.kind, d.category, d.name
    from public.quest_item_ideas d
    where d.quest_id = v_prev
    order by d.created_at
    limit 100
    on conflict (quest_id, kind, name) do nothing;
  else
    insert into public.quest_item_ideas (quest_id, kind, category, name)
    select new.id, d.kind, d.category, d.name
    from public.default_item_ideas() d
    on conflict (quest_id, kind, name) do nothing;
  end if;
  return new;
end;
$$;

create trigger quests_add_item_ideas
  after insert on public.quests
  for each row execute function public.add_quest_item_ideas();

-- いまあるクエストにも、決まったものを入れておく
insert into public.quest_item_ideas (quest_id, kind, category, name)
select q.id, d.kind, d.category, d.name
from public.quests q
cross join public.default_item_ideas() d
on conflict (quest_id, kind, name) do nothing;

revoke execute on function public.default_item_ideas() from public, anon, authenticated;
revoke execute on function public.keep_deleted_item_idea() from public, anon, authenticated;
revoke execute on function public.add_quest_item_ideas() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. デイキャンプ（日帰り）
-- ---------------------------------------------------------------------
alter table public.quests add column is_day_trip boolean not null default false;

-- 日帰りのクエストは、泊まりにしかいらない持ち物を外す（トリガーで「あると便利なもの」に入る）
-- quests_add_preset_items（必須の持ち物を入れる）の後に動くよう、名前の順を後ろにしている
create or replace function public.remove_overnight_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_day_trip then
    delete from public.quest_items
    where quest_id = new.id
      and kind = 'gear'
      and name in ('寝袋（シュラフ）', 'マット', '歯ブラシ', '洗面用具');
  end if;
  return new;
end;
$$;

create trigger quests_remove_overnight_items
  after insert on public.quests
  for each row execute function public.remove_overnight_items();

revoke execute on function public.remove_overnight_items() from public, anon, authenticated;

-- クエストを貼り出す（p_day_trip を追加）
drop function if exists
  public.create_quest(uuid, text, text, public.schedule_mode, integer, date, date, jsonb, jsonb);

create or replace function public.create_quest(
  p_guild_id uuid,
  p_title text,
  p_description text,
  p_schedule_mode public.schedule_mode,
  p_capacity integer default null,
  p_start_date date default null,
  p_end_date date default null,
  p_periods jsonb default '[]'::jsonb,
  p_campsites jsonb default '[]'::jsonb,
  p_day_trip boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_quest_id uuid;
begin
  if v_user_id is null then
    raise exception 'ログインが必要です' using errcode = '42501';
  end if;
  if not public.is_guild_member(p_guild_id) then
    raise exception 'このギルドのメンバーではありません' using errcode = '42501';
  end if;
  if p_schedule_mode = 'fixed' and p_start_date is null then
    raise exception '日程を入力してください' using errcode = '22023';
  end if;
  if jsonb_typeof(p_periods) <> 'array' or jsonb_array_length(p_periods) > 5 then
    raise exception '日程の候補は5つまでです' using errcode = '22023';
  end if;
  if jsonb_typeof(p_campsites) <> 'array' or jsonb_array_length(p_campsites) > 5 then
    raise exception 'キャンプ場の候補は5つまでです' using errcode = '22023';
  end if;

  insert into public.quests (
    guild_id, title, description, schedule_mode, status, capacity, start_date, end_date,
    is_day_trip, created_by
  )
  values (
    p_guild_id,
    trim(p_title),
    nullif(trim(p_description), ''),
    p_schedule_mode,
    case when p_schedule_mode = 'fixed' then 'scheduled' else 'planning' end::public.quest_status,
    p_capacity,
    case when p_schedule_mode = 'fixed' then p_start_date end,
    case
      when p_schedule_mode <> 'fixed' then null
      when coalesce(p_day_trip, false) then p_start_date
      else coalesce(p_end_date, p_start_date)
    end,
    coalesce(p_day_trip, false),
    v_user_id
  )
  returning id into v_quest_id;

  insert into public.quest_members (quest_id, user_id, role)
  values (v_quest_id, v_user_id, 'leader');

  if p_schedule_mode = 'poll' then
    insert into public.date_candidates (quest_id, step, label, start_date, end_date, sort_order)
    select
      v_quest_id,
      1,
      trim(p ->> 'label'),
      nullif(p ->> 'start_date', '')::date,
      nullif(p ->> 'end_date', '')::date,
      (ord - 1)::integer
    from jsonb_array_elements(p_periods) with ordinality as t (p, ord);
  end if;

  insert into public.campsite_candidates (quest_id, name, url, sort_order)
  select
    v_quest_id,
    trim(c ->> 'name'),
    nullif(trim(c ->> 'url'), ''),
    (ord - 1)::integer
  from jsonb_array_elements(p_campsites) with ordinality as t (c, ord);

  return v_quest_id;
end;
$$;

revoke execute on function
  public.create_quest(uuid, text, text, public.schedule_mode, integer, date, date, jsonb, jsonb, boolean)
  from public, anon;
grant execute on function
  public.create_quest(uuid, text, text, public.schedule_mode, integer, date, date, jsonb, jsonb, boolean)
  to authenticated;
