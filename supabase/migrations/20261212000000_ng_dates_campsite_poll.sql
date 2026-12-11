-- =====================================================================
-- 日程調整の作り替えとキャンプ場アンケート
-- - 日程の候補（期間）は最大 4 つ。期間ごとに ◎△× と、◎△ のときは「行けない日」を選ぶ
-- - STEP 2（具体的な日付への投票）はやめ、依頼主が日ごとの集計を見て初日・最終日を決める
-- - 回答は「送信」でまとめて保存する（submit_quest_answers）
-- - キャンプ場アンケート（任意）：依頼主が候補を出し、受注した人が 1 人 1 票。依頼主が決定する
-- ※ STEP 2 の候補と回答は削除する
-- =====================================================================

-- ---------------------------------------------------------------------
-- 日程：行けない日
-- ---------------------------------------------------------------------
alter table public.date_responses
  add column ng_dates date[] not null default '{}';

-- STEP 2 をやめる
delete from public.date_candidates where step = 2;
update public.quests set schedule_step = 1, selected_period_id = null where schedule_step = 2;

-- 期間の候補は 4 つまで
create or replace function public.limit_period_candidates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.step = 1 and (
    select count(*) from public.date_candidates where quest_id = new.quest_id and step = 1
  ) >= 4 then
    raise exception '日程の候補は4つまでです' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger date_candidates_limit
  before insert on public.date_candidates
  for each row execute function public.limit_period_candidates();

-- 依頼主が初日・最終日を決める（参加者で日程調整するクエスト）
create or replace function public.decide_schedule_dates(
  p_quest_id uuid,
  p_start_date date,
  p_end_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_quest_leader(p_quest_id) then
    raise exception '日程を決められるのは依頼主だけです' using errcode = '42501';
  end if;
  if p_start_date is null or p_end_date is null or p_start_date > p_end_date then
    raise exception '初日と最終日を正しく選んでください' using errcode = '22023';
  end if;
  if p_end_date - p_start_date > 13 then
    raise exception '日程は2週間以内にしてください' using errcode = '22023';
  end if;

  update public.quests
  set status = 'scheduled',
      start_date = p_start_date,
      end_date = p_end_date,
      schedule_step = 1,
      selected_period_id = null
  where id = p_quest_id and schedule_mode = 'poll' and status = 'planning';

  if not found then
    raise exception '日程調整中のクエストではありません' using errcode = 'P0001';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- キャンプ場アンケート
-- ---------------------------------------------------------------------
create table public.campsite_candidates (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  url text check (url is null or (char_length(url) <= 500 and url ~ '^https?://')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index campsite_candidates_quest_id_idx on public.campsite_candidates (quest_id, sort_order);

create table public.campsite_votes (
  quest_id uuid not null references public.quests (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  candidate_id uuid not null references public.campsite_candidates (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (quest_id, user_id)
);

-- 決まったキャンプ場（未定なら null）
alter table public.quests
  add column campsite_candidate_id uuid references public.campsite_candidates (id) on delete set null;

-- キャンプ場の候補は 5 つまで
create or replace function public.limit_campsite_candidates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.campsite_candidates where quest_id = new.quest_id) >= 5 then
    raise exception 'キャンプ場の候補は5つまでです' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger campsite_candidates_limit
  before insert on public.campsite_candidates
  for each row execute function public.limit_campsite_candidates();

alter table public.campsite_candidates enable row level security;
alter table public.campsite_votes enable row level security;

-- 候補：ギルドのメンバーは見られる。追加・削除は依頼主だけ
create policy "campsite_candidates_select_guild_member" on public.campsite_candidates
  for select to authenticated
  using (public.can_view_quest(quest_id));

create policy "campsite_candidates_insert_leader" on public.campsite_candidates
  for insert to authenticated
  with check (public.is_quest_leader(quest_id));

create policy "campsite_candidates_delete_leader" on public.campsite_candidates
  for delete to authenticated
  using (public.is_quest_leader(quest_id));

-- 投票：ギルドのメンバーは見られる。変更は submit_quest_answers 経由のみ
create policy "campsite_votes_select_guild_member" on public.campsite_votes
  for select to authenticated
  using (public.can_view_quest(quest_id));

-- 依頼主がキャンプ場を決める（null で未定に戻す）
create or replace function public.decide_campsite(p_quest_id uuid, p_candidate_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_quest_leader(p_quest_id) then
    raise exception 'キャンプ場を決められるのは依頼主だけです' using errcode = '42501';
  end if;
  if p_candidate_id is not null and not exists (
    select 1 from public.campsite_candidates where id = p_candidate_id and quest_id = p_quest_id
  ) then
    raise exception 'キャンプ場の候補が見つかりません' using errcode = 'P0002';
  end if;

  update public.quests set campsite_candidate_id = p_candidate_id where id = p_quest_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 回答をまとめて保存する（受注した本人のみ）
-- p_dates: [{ "candidate_id": "...", "answer": "yes|maybe|no", "ng_dates": ["2027-01-09", ...] }, ...]
--          null なら日程の回答は変えない。配列にない候補の回答は消す
-- p_campsite_id: 投票するキャンプ場。null なら投票を取り消す（キャンプ場が決まった後は変えない）
-- ---------------------------------------------------------------------
create or replace function public.submit_quest_answers(
  p_quest_id uuid,
  p_dates jsonb,
  p_campsite_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_quest public.quests%rowtype;
  v_item jsonb;
  v_candidate public.date_candidates%rowtype;
  v_answer public.date_answer;
  v_ng date[];
  v_ids uuid[] := '{}';
begin
  if v_user_id is null or not public.is_quest_member(p_quest_id) then
    raise exception '回答できるのは、このクエストに参加している人だけです' using errcode = '42501';
  end if;

  select * into v_quest from public.quests where id = p_quest_id;

  -- 日程
  if p_dates is not null and v_quest.schedule_mode = 'poll' and v_quest.status = 'planning' then
    if jsonb_typeof(p_dates) <> 'array' then
      raise exception '回答の形式が正しくありません' using errcode = '22023';
    end if;

    for v_item in select * from jsonb_array_elements(p_dates)
    loop
      select * into v_candidate
      from public.date_candidates
      where id = (v_item ->> 'candidate_id')::uuid and quest_id = p_quest_id and step = 1;
      if not found then
        raise exception '日程の候補が見つかりません' using errcode = 'P0002';
      end if;

      v_answer := (v_item ->> 'answer')::public.date_answer;
      v_ng := coalesce(
        (select array_agg(distinct d::date order by d::date)
         from jsonb_array_elements_text(coalesce(v_item -> 'ng_dates', '[]'::jsonb)) as t (d)),
        '{}'
      );
      -- × なら行けない日はいらない。日付のない候補も同じ
      if v_answer = 'no' or v_candidate.start_date is null then
        v_ng := '{}';
      elsif exists (
        select 1 from unnest(v_ng) as d
        where d < v_candidate.start_date or d > coalesce(v_candidate.end_date, v_candidate.start_date)
      ) then
        raise exception '行けない日は候補の期間の中から選んでください' using errcode = '22023';
      end if;

      insert into public.date_responses (candidate_id, user_id, quest_id, answer, ng_dates)
      values (v_candidate.id, v_user_id, p_quest_id, v_answer, v_ng)
      on conflict (candidate_id, user_id)
      do update set answer = excluded.answer, ng_dates = excluded.ng_dates;

      v_ids := v_ids || v_candidate.id;
    end loop;

    delete from public.date_responses
    where quest_id = p_quest_id and user_id = v_user_id and not (candidate_id = any (v_ids));
  end if;

  -- キャンプ場
  if v_quest.campsite_candidate_id is null then
    if p_campsite_id is null then
      delete from public.campsite_votes where quest_id = p_quest_id and user_id = v_user_id;
    else
      if not exists (
        select 1 from public.campsite_candidates where id = p_campsite_id and quest_id = p_quest_id
      ) then
        raise exception 'キャンプ場の候補が見つかりません' using errcode = 'P0002';
      end if;
      insert into public.campsite_votes (quest_id, user_id, candidate_id)
      values (p_quest_id, v_user_id, p_campsite_id)
      on conflict (quest_id, user_id) do update set candidate_id = excluded.candidate_id;
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- クエストの貼り出し：期間は 4 つまで（日付つき）、キャンプ場の候補（任意・5 つまで）
-- p_campsites = [{ "name": "ふもとっぱら", "url": "https://..." }, ...]
-- ---------------------------------------------------------------------
drop function if exists public.create_quest(uuid, text, text, public.schedule_mode, integer, date, date, jsonb);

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
  if jsonb_typeof(p_periods) <> 'array' or jsonb_array_length(p_periods) > 4 then
    raise exception '日程の候補は4つまでです' using errcode = '22023';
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

-- ---------------------------------------------------------------------
-- 関数の実行権限
-- ---------------------------------------------------------------------
revoke execute on function public.limit_period_candidates() from public, anon, authenticated;
revoke execute on function public.limit_campsite_candidates() from public, anon, authenticated;
revoke execute on function public.decide_schedule_dates(uuid, date, date) from public, anon;
revoke execute on function public.decide_campsite(uuid, uuid) from public, anon;
revoke execute on function public.submit_quest_answers(uuid, jsonb, uuid) from public, anon;
revoke execute on function
  public.create_quest(uuid, text, text, public.schedule_mode, integer, date, date, jsonb, jsonb)
  from public, anon;

grant execute on function public.decide_schedule_dates(uuid, date, date) to authenticated;
grant execute on function public.decide_campsite(uuid, uuid) to authenticated;
grant execute on function public.submit_quest_answers(uuid, jsonb, uuid) to authenticated;
grant execute on function
  public.create_quest(uuid, text, text, public.schedule_mode, integer, date, date, jsonb, jsonb)
  to authenticated;
