-- 日程の候補を 5 つまでにする（ボタンで選ぶ 4 つ＋自由に書く 1 つ）

create or replace function public.limit_period_candidates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.step = 1 and (
    select count(*) from public.date_candidates where quest_id = new.quest_id and step = 1
  ) >= 5 then
    raise exception '日程の候補は5つまでです' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function public.create_quest(
  p_guild_id uuid,
  p_title text,
  p_description text,
  p_schedule_mode public.schedule_mode,
  p_capacity integer default null,
  p_start_date date default null,
  p_end_date date default null,
  p_periods jsonb default '[]'::jsonb,
  p_campsites jsonb default '[]'::jsonb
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
    guild_id, title, description, schedule_mode, status, capacity, start_date, end_date, created_by
  )
  values (
    p_guild_id,
    trim(p_title),
    nullif(trim(p_description), ''),
    p_schedule_mode,
    case when p_schedule_mode = 'fixed' then 'scheduled' else 'planning' end::public.quest_status,
    p_capacity,
    case when p_schedule_mode = 'fixed' then p_start_date end,
    case when p_schedule_mode = 'fixed' then coalesce(p_end_date, p_start_date) end,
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

revoke execute on function public.limit_period_candidates() from public, anon, authenticated;
revoke execute on function
  public.create_quest(uuid, text, text, public.schedule_mode, integer, date, date, jsonb, jsonb)
  from public, anon;
grant execute on function
  public.create_quest(uuid, text, text, public.schedule_mode, integer, date, date, jsonb, jsonb)
  to authenticated;
