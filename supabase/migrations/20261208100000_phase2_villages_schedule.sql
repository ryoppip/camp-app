-- =====================================================================
-- Phase 2: 村・村の参加者・日程候補・日程回答
-- 設計: docs/DESIGN.md 4章・6章
-- =====================================================================

create type public.village_status as enum ('planning', 'scheduled', 'preparing', 'finished');
create type public.village_role as enum ('organizer', 'member');
create type public.attendance_status as enum ('undecided', 'going', 'not_going');
create type public.date_answer as enum ('yes', 'maybe', 'no');

-- ---------------------------------------------------------------------
-- villages（1回のキャンプ企画）
-- ---------------------------------------------------------------------
create table public.villages (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  description text check (char_length(description) <= 500),
  status public.village_status not null default 'planning',
  -- 日程調整の段階: 1 = 大まかな期間、2 = 具体的な日付
  schedule_step smallint not null default 1 check (schedule_step in (1, 2)),
  -- STEP 2 で絞り込む対象の期間（STEP 1 の候補）
  selected_period_id uuid,
  start_date date,
  end_date date,
  -- 村ごとの招待キー（後のフェーズで使う）
  invite_code text unique,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (start_date is null or end_date is null or start_date <= end_date)
);

create index villages_guild_id_idx on public.villages (guild_id);

create trigger villages_set_updated_at
  before update on public.villages
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- village_members（村の参加者）
-- ---------------------------------------------------------------------
create table public.village_members (
  village_id uuid not null references public.villages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.village_role not null default 'member',
  attendance public.attendance_status not null default 'undecided',
  joined_at timestamptz not null default now(),
  primary key (village_id, user_id)
);

create index village_members_user_id_idx on public.village_members (user_id);

-- ---------------------------------------------------------------------
-- date_candidates（日程候補。STEP 1 の期間と STEP 2 の日付）
-- ---------------------------------------------------------------------
create table public.date_candidates (
  id uuid primary key default gen_random_uuid(),
  village_id uuid not null references public.villages (id) on delete cascade,
  step smallint not null check (step in (1, 2)),
  -- STEP 2 の日付が、どの期間（STEP 1 の候補）の中にあるか
  parent_id uuid references public.date_candidates (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 40),
  start_date date,
  end_date date,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  check (start_date is null or end_date is null or start_date <= end_date),
  check ((step = 1 and parent_id is null) or step = 2)
);

create index date_candidates_village_id_idx on public.date_candidates (village_id, step, sort_order);

alter table public.villages
  add constraint villages_selected_period_id_fkey
  foreign key (selected_period_id) references public.date_candidates (id) on delete set null;

-- ---------------------------------------------------------------------
-- date_responses（日程回答。1人1候補につき1つ）
-- village_id は RLS と集計のため候補から自動で入れる
-- ---------------------------------------------------------------------
create table public.date_responses (
  candidate_id uuid not null references public.date_candidates (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  village_id uuid not null references public.villages (id) on delete cascade,
  answer public.date_answer not null,
  comment text check (char_length(comment) <= 100),
  updated_at timestamptz not null default now(),
  primary key (candidate_id, user_id)
);

create index date_responses_village_id_idx on public.date_responses (village_id);

create or replace function public.date_responses_fill_village()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select village_id into new.village_id
  from public.date_candidates
  where id = new.candidate_id;
  return new;
end;
$$;

create trigger date_responses_fill_village
  before insert or update of candidate_id on public.date_responses
  for each row execute function public.date_responses_fill_village();

create trigger date_responses_set_updated_at
  before update on public.date_responses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- RLS 用のヘルパー
-- ---------------------------------------------------------------------
create or replace function public.is_village_member(p_village_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.village_members
    where village_id = p_village_id and user_id = (select auth.uid())
  );
$$;

create or replace function public.is_village_organizer(p_village_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.village_members
    where village_id = p_village_id and user_id = (select auth.uid()) and role = 'organizer'
  );
$$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.villages enable row level security;
alter table public.village_members enable row level security;
alter table public.date_candidates enable row level security;
alter table public.date_responses enable row level security;

-- villages: ギルドのメンバーは一覧で見られる。名前と説明の変更・削除は企画者だけ
-- 作成と状態の変更は RPC 経由のみ（列単位の権限で name / description 以外は更新できない）
create policy "villages_select_guild_member" on public.villages
  for select to authenticated
  using (public.is_guild_member(guild_id));

create policy "villages_update_organizer" on public.villages
  for update to authenticated
  using (public.is_village_organizer(id))
  with check (public.is_village_organizer(id));

create policy "villages_delete_organizer" on public.villages
  for delete to authenticated
  using (public.is_village_organizer(id));

revoke update on public.villages from authenticated;
grant update (name, description) on public.villages to authenticated;

-- village_members: 村の参加者どうしで見られる。参加状況は本人か企画者が変えられる
create policy "village_members_select_member" on public.village_members
  for select to authenticated
  using (public.is_village_member(village_id));

create policy "village_members_update_self_or_organizer" on public.village_members
  for update to authenticated
  using (user_id = (select auth.uid()) or public.is_village_organizer(village_id))
  with check (user_id = (select auth.uid()) or public.is_village_organizer(village_id));

revoke update on public.village_members from authenticated;
grant update (attendance) on public.village_members to authenticated;

-- date_candidates: 参加者は見られる。追加・編集・削除は企画者だけ
create policy "date_candidates_select_member" on public.date_candidates
  for select to authenticated
  using (public.is_village_member(village_id));

create policy "date_candidates_insert_organizer" on public.date_candidates
  for insert to authenticated
  with check (public.is_village_organizer(village_id));

create policy "date_candidates_update_organizer" on public.date_candidates
  for update to authenticated
  using (public.is_village_organizer(village_id))
  with check (public.is_village_organizer(village_id));

create policy "date_candidates_delete_organizer" on public.date_candidates
  for delete to authenticated
  using (public.is_village_organizer(village_id));

-- date_responses: 参加者は全員の回答を見られる。自分の回答だけ書ける
create policy "date_responses_select_member" on public.date_responses
  for select to authenticated
  using (public.is_village_member(village_id));

create policy "date_responses_insert_self" on public.date_responses
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_village_member(village_id));

create policy "date_responses_update_self" on public.date_responses
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.is_village_member(village_id));

create policy "date_responses_delete_self" on public.date_responses
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- RPC
-- ---------------------------------------------------------------------

-- 村を作る: ギルドの全員を参加者（未定）にし、作成者を企画者にする。STEP 1 の期間候補も登録する
-- p_periods: [{ "label": "12月後半", "start_date": "2026-12-16", "end_date": "2026-12-31" }, ...]
create or replace function public.create_village(
  p_guild_id uuid,
  p_name text,
  p_description text default null,
  p_periods jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_village_id uuid;
begin
  if v_user_id is null then
    raise exception 'ログインが必要です' using errcode = '42501';
  end if;
  if not public.is_guild_member(p_guild_id) then
    raise exception 'このギルドのメンバーではありません' using errcode = '42501';
  end if;
  if jsonb_typeof(p_periods) <> 'array' or jsonb_array_length(p_periods) > 12 then
    raise exception '日程候補は12個までです' using errcode = '22023';
  end if;

  insert into public.villages (guild_id, name, description, created_by)
  values (p_guild_id, trim(p_name), nullif(trim(p_description), ''), v_user_id)
  returning id into v_village_id;

  insert into public.village_members (village_id, user_id, role)
  select
    v_village_id,
    gm.user_id,
    case when gm.user_id = v_user_id then 'organizer' else 'member' end::public.village_role
  from public.guild_members gm
  where gm.guild_id = p_guild_id;

  insert into public.date_candidates (village_id, step, label, start_date, end_date, sort_order)
  select
    v_village_id,
    1,
    trim(p ->> 'label'),
    nullif(p ->> 'start_date', '')::date,
    nullif(p ->> 'end_date', '')::date,
    (ord - 1)::integer
  from jsonb_array_elements(p_periods) with ordinality as t (p, ord);

  return v_village_id;
end;
$$;

-- STEP 1 の期間を選んで STEP 2（具体的な日付）へ進む
create or replace function public.select_schedule_period(p_village_id uuid, p_candidate_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_village_organizer(p_village_id) then
    raise exception '日程を進められるのは企画者だけです' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.date_candidates
    where id = p_candidate_id and village_id = p_village_id and step = 1
  ) then
    raise exception '期間の候補が見つかりません' using errcode = 'P0002';
  end if;

  update public.villages
  set schedule_step = 2,
      selected_period_id = p_candidate_id,
      status = 'planning',
      start_date = null,
      end_date = null
  where id = p_village_id;
end;
$$;

-- STEP 1（期間の調整）に戻る。STEP 2 の候補と回答は残す
create or replace function public.back_to_period_step(p_village_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_village_organizer(p_village_id) then
    raise exception '日程を変更できるのは企画者だけです' using errcode = '42501';
  end if;

  update public.villages
  set schedule_step = 1,
      selected_period_id = null,
      status = 'planning',
      start_date = null,
      end_date = null
  where id = p_village_id;
end;
$$;

-- STEP 2 の日付候補で日程を決定する
create or replace function public.decide_schedule(p_village_id uuid, p_candidate_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start date;
  v_end date;
begin
  if not public.is_village_organizer(p_village_id) then
    raise exception '日程を決められるのは企画者だけです' using errcode = '42501';
  end if;

  select start_date, coalesce(end_date, start_date) into v_start, v_end
  from public.date_candidates
  where id = p_candidate_id and village_id = p_village_id and step = 2;

  if v_start is null then
    raise exception '日付の候補が見つかりません' using errcode = 'P0002';
  end if;

  update public.villages
  set status = 'scheduled',
      start_date = v_start,
      end_date = v_end
  where id = p_village_id;
end;
$$;

-- 決定した日程を取り消して、調整中に戻す
create or replace function public.reopen_schedule(p_village_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_village_organizer(p_village_id) then
    raise exception '日程を変更できるのは企画者だけです' using errcode = '42501';
  end if;

  update public.villages
  set status = 'planning',
      start_date = null,
      end_date = null
  where id = p_village_id;
end;
$$;

-- 招待コードでギルドに参加する（Phase 1 から変更）
-- 新しく参加した人は、そのギルドの終了していない村にも参加者（未定）として加わる
create or replace function public.join_guild_by_code(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_guild_id uuid;
  v_inserted integer;
begin
  if v_user_id is null then
    raise exception 'ログインが必要です' using errcode = '42501';
  end if;

  select id into v_guild_id
  from public.guilds
  where invite_code = public.normalize_invite_code(p_code);

  if v_guild_id is null then
    raise exception '招待キーが見つかりません' using errcode = 'P0002';
  end if;

  insert into public.guild_members (guild_id, user_id, role)
  values (v_guild_id, v_user_id, 'member')
  on conflict (guild_id, user_id) do nothing;

  get diagnostics v_inserted = row_count;

  if v_inserted > 0 then
    insert into public.village_members (village_id, user_id, role)
    select v.id, v_user_id, 'member'
    from public.villages v
    where v.guild_id = v_guild_id and v.status <> 'finished'
    on conflict (village_id, user_id) do nothing;
  end if;

  return v_guild_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 関数の実行権限
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;

grant execute on function
  public.is_village_member(uuid),
  public.is_village_organizer(uuid),
  public.create_village(uuid, text, text, jsonb),
  public.select_schedule_period(uuid, uuid),
  public.back_to_period_step(uuid),
  public.decide_schedule(uuid, uuid),
  public.reopen_schedule(uuid),
  public.join_guild_by_code(text)
to authenticated;

revoke execute on function public.date_responses_fill_village() from authenticated;
