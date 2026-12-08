-- =====================================================================
-- 村（1回のキャンプ企画）を、ギルドのクエスト（募集）に作り替える
-- - 「村」はアプリ全体の拠点（ホーム）の呼び名になり、DB の実体はなくなる
-- - ギルドの掲示板にクエストを貼り出し、行きたい人が受注して参加者になる
-- - 日程は「決めて募集（fixed）」か「参加者で調整（poll）」を選ぶ
-- ※ Phase 2 の村・日程のデータは削除される（ギルドとアカウントは残る）
-- =====================================================================

-- ---------------------------------------------------------------------
-- Phase 2 のオブジェクトを削除（ポリシーが関数に依存するため、テーブルを先に消す）
-- ---------------------------------------------------------------------
drop table if exists public.date_responses cascade;
drop table if exists public.date_candidates cascade;
drop table if exists public.village_members cascade;
drop table if exists public.villages cascade;

drop function if exists public.create_village(uuid, text, text, jsonb);
drop function if exists public.select_schedule_period(uuid, uuid);
drop function if exists public.back_to_period_step(uuid);
drop function if exists public.decide_schedule(uuid, uuid);
drop function if exists public.reopen_schedule(uuid);
drop function if exists public.date_responses_fill_village();
drop function if exists public.is_village_member(uuid);
drop function if exists public.is_village_organizer(uuid);

drop type if exists public.village_status;
drop type if exists public.village_role;
drop type if exists public.attendance_status;
-- date_answer（yes / maybe / no）はそのまま使う

-- ギルド参加の関数を Phase 1 の形に戻す（村への自動参加をやめる）
create or replace function public.join_guild_by_code(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_guild_id uuid;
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

  return v_guild_id;
end;
$$;

-- ---------------------------------------------------------------------
-- quests（ギルドの掲示板に貼り出すキャンプの募集）
-- ---------------------------------------------------------------------
create type public.quest_status as enum ('planning', 'scheduled', 'preparing', 'cleared');
create type public.quest_role as enum ('leader', 'member');
create type public.schedule_mode as enum ('fixed', 'poll');

create table public.quests (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 40),
  description text check (char_length(description) <= 500),
  -- fixed: 依頼主が日程を決めて募集 / poll: 受注した人で日程を調整
  schedule_mode public.schedule_mode not null,
  status public.quest_status not null default 'planning',
  -- 受注を受け付けているか（依頼主が締め切れる）
  recruiting boolean not null default true,
  -- 定員（依頼主を含む）。null なら制限なし
  capacity smallint check (capacity is null or capacity between 2 and 50),
  -- 日程調整の段階: 1 = 大まかな期間、2 = 具体的な日付（poll のみ）
  schedule_step smallint not null default 1 check (schedule_step in (1, 2)),
  selected_period_id uuid,
  start_date date,
  end_date date,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (start_date is null or end_date is null or start_date <= end_date),
  check (schedule_mode = 'poll' or start_date is not null)
);

create index quests_guild_id_idx on public.quests (guild_id, created_at desc);

create trigger quests_set_updated_at
  before update on public.quests
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- quest_members（受注した人）
-- ---------------------------------------------------------------------
create table public.quest_members (
  quest_id uuid not null references public.quests (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.quest_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (quest_id, user_id)
);

create index quest_members_user_id_idx on public.quest_members (user_id);

-- ---------------------------------------------------------------------
-- date_candidates / date_responses（参加者で日程調整するクエスト用）
-- ---------------------------------------------------------------------
create table public.date_candidates (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests (id) on delete cascade,
  step smallint not null check (step in (1, 2)),
  parent_id uuid references public.date_candidates (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 40),
  start_date date,
  end_date date,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  check (start_date is null or end_date is null or start_date <= end_date),
  check ((step = 1 and parent_id is null) or step = 2)
);

create index date_candidates_quest_id_idx on public.date_candidates (quest_id, step, sort_order);

alter table public.quests
  add constraint quests_selected_period_id_fkey
  foreign key (selected_period_id) references public.date_candidates (id) on delete set null;

create table public.date_responses (
  candidate_id uuid not null references public.date_candidates (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  quest_id uuid not null references public.quests (id) on delete cascade,
  answer public.date_answer not null,
  comment text check (char_length(comment) <= 100),
  updated_at timestamptz not null default now(),
  primary key (candidate_id, user_id)
);

create index date_responses_quest_id_idx on public.date_responses (quest_id);

-- quest_id は候補から自動で入れる（RLS と集計のため）
create or replace function public.date_responses_fill_quest()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select quest_id into new.quest_id
  from public.date_candidates
  where id = new.candidate_id;
  return new;
end;
$$;

create trigger date_responses_fill_quest
  before insert or update of candidate_id on public.date_responses
  for each row execute function public.date_responses_fill_quest();

create trigger date_responses_set_updated_at
  before update on public.date_responses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- RLS 用のヘルパー
-- ---------------------------------------------------------------------
create or replace function public.is_quest_member(p_quest_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.quest_members
    where quest_id = p_quest_id and user_id = (select auth.uid())
  );
$$;

create or replace function public.is_quest_leader(p_quest_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.quest_members
    where quest_id = p_quest_id and user_id = (select auth.uid()) and role = 'leader'
  );
$$;

-- クエストが貼られているギルドのメンバーか（掲示板は受注前でも見られる）
create or replace function public.can_view_quest(p_quest_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.quests q
    join public.guild_members gm on gm.guild_id = q.guild_id
    where q.id = p_quest_id and gm.user_id = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.quests enable row level security;
alter table public.quest_members enable row level security;
alter table public.date_candidates enable row level security;
alter table public.date_responses enable row level security;

-- quests: ギルドのメンバーは掲示板で見られる。題名と依頼内容の変更・削除は依頼主だけ
-- 作成・状態の変更は RPC 経由のみ
create policy "quests_select_guild_member" on public.quests
  for select to authenticated
  using (public.is_guild_member(guild_id));

create policy "quests_update_leader" on public.quests
  for update to authenticated
  using (public.is_quest_leader(id))
  with check (public.is_quest_leader(id));

create policy "quests_delete_leader" on public.quests
  for delete to authenticated
  using (public.is_quest_leader(id));

revoke update on public.quests from authenticated;
grant update (title, description) on public.quests to authenticated;

-- quest_members: ギルドのメンバーは誰が受注しているか見られる。受注・取り消しは RPC 経由のみ
create policy "quest_members_select_guild_member" on public.quest_members
  for select to authenticated
  using (public.can_view_quest(quest_id));

-- date_candidates: ギルドのメンバーは見られる（受注前に候補を確認できる）。編集は依頼主だけ
create policy "date_candidates_select_guild_member" on public.date_candidates
  for select to authenticated
  using (public.can_view_quest(quest_id));

create policy "date_candidates_insert_leader" on public.date_candidates
  for insert to authenticated
  with check (public.is_quest_leader(quest_id));

create policy "date_candidates_update_leader" on public.date_candidates
  for update to authenticated
  using (public.is_quest_leader(quest_id))
  with check (public.is_quest_leader(quest_id));

create policy "date_candidates_delete_leader" on public.date_candidates
  for delete to authenticated
  using (public.is_quest_leader(quest_id));

-- date_responses: ギルドのメンバーは見られる。回答できるのは受注した本人だけ
create policy "date_responses_select_guild_member" on public.date_responses
  for select to authenticated
  using (public.can_view_quest(quest_id));

create policy "date_responses_insert_self" on public.date_responses
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_quest_member(quest_id));

create policy "date_responses_update_self" on public.date_responses
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.is_quest_member(quest_id));

create policy "date_responses_delete_self" on public.date_responses
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- RPC
-- ---------------------------------------------------------------------

-- クエストを貼り出す。依頼主は自動で受注済み（leader）になる
-- fixed: p_start_date 必須。日程決定の状態で始まる
-- poll : p_periods = [{ "label": "12月後半", "start_date": "...", "end_date": "..." }, ...]
create or replace function public.create_quest(
  p_guild_id uuid,
  p_title text,
  p_description text,
  p_schedule_mode public.schedule_mode,
  p_capacity integer default null,
  p_start_date date default null,
  p_end_date date default null,
  p_periods jsonb default '[]'::jsonb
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
  if jsonb_typeof(p_periods) <> 'array' or jsonb_array_length(p_periods) > 12 then
    raise exception '日程の候補は12個までです' using errcode = '22023';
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

  return v_quest_id;
end;
$$;

-- クエストを受注する（受付中・定員に空きがあるときだけ）
create or replace function public.accept_quest(p_quest_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_quest public.quests%rowtype;
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'ログインが必要です' using errcode = '42501';
  end if;

  -- 定員の判定が同時の受注で崩れないよう、クエストの行をロックする
  select * into v_quest from public.quests where id = p_quest_id for update;
  if not found or not public.is_guild_member(v_quest.guild_id) then
    raise exception 'クエストが見つかりません' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.quest_members where quest_id = p_quest_id and user_id = v_user_id
  ) then
    return;
  end if;
  if not v_quest.recruiting or v_quest.status = 'cleared' then
    raise exception 'このクエストの受付は終了しています' using errcode = 'P0001';
  end if;

  select count(*) into v_count from public.quest_members where quest_id = p_quest_id;
  if v_quest.capacity is not null and v_count >= v_quest.capacity then
    raise exception '定員に達しています' using errcode = 'P0001';
  end if;

  insert into public.quest_members (quest_id, user_id, role)
  values (p_quest_id, v_user_id, 'member');
end;
$$;

-- 受注を取り消す（依頼主は取り消せない）
create or replace function public.leave_quest(p_quest_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.is_quest_leader(p_quest_id) then
    raise exception '依頼主は受注を取り消せません' using errcode = 'P0001';
  end if;

  delete from public.quest_members
  where quest_id = p_quest_id and user_id = (select auth.uid());
end;
$$;

-- 受付を締め切る・再開する（依頼主のみ）
create or replace function public.set_quest_recruiting(p_quest_id uuid, p_recruiting boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_quest_leader(p_quest_id) then
    raise exception '受付を変更できるのは依頼主だけです' using errcode = '42501';
  end if;

  update public.quests set recruiting = p_recruiting where id = p_quest_id;
end;
$$;

-- クエストクリア（キャンプが終わったら依頼主が記録する）
create or replace function public.clear_quest(p_quest_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_quest_leader(p_quest_id) then
    raise exception 'クリアにできるのは依頼主だけです' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.quests
    where id = p_quest_id and status in ('scheduled', 'preparing') and start_date is not null
  ) then
    raise exception '日程が決まってからクリアにできます' using errcode = 'P0001';
  end if;

  update public.quests set status = 'cleared', recruiting = false where id = p_quest_id;
end;
$$;

-- STEP 1 の期間を選んで STEP 2（具体的な日付）へ進む
create or replace function public.select_schedule_period(p_quest_id uuid, p_candidate_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_quest_leader(p_quest_id) then
    raise exception '日程を進められるのは依頼主だけです' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.date_candidates
    where id = p_candidate_id and quest_id = p_quest_id and step = 1
  ) then
    raise exception '期間の候補が見つかりません' using errcode = 'P0002';
  end if;

  update public.quests
  set schedule_step = 2,
      selected_period_id = p_candidate_id,
      status = 'planning',
      start_date = null,
      end_date = null
  where id = p_quest_id and schedule_mode = 'poll';
end;
$$;

-- STEP 1（期間の調整）に戻る。STEP 2 の候補と回答は残す
create or replace function public.back_to_period_step(p_quest_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_quest_leader(p_quest_id) then
    raise exception '日程を変更できるのは依頼主だけです' using errcode = '42501';
  end if;

  update public.quests
  set schedule_step = 1,
      selected_period_id = null,
      status = 'planning',
      start_date = null,
      end_date = null
  where id = p_quest_id and schedule_mode = 'poll';
end;
$$;

-- STEP 2 の日付候補で日程を決定する
create or replace function public.decide_schedule(p_quest_id uuid, p_candidate_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start date;
  v_end date;
begin
  if not public.is_quest_leader(p_quest_id) then
    raise exception '日程を決められるのは依頼主だけです' using errcode = '42501';
  end if;

  select start_date, coalesce(end_date, start_date) into v_start, v_end
  from public.date_candidates
  where id = p_candidate_id and quest_id = p_quest_id and step = 2;

  if v_start is null then
    raise exception '日付の候補が見つかりません' using errcode = 'P0002';
  end if;

  update public.quests
  set status = 'scheduled',
      start_date = v_start,
      end_date = v_end
  where id = p_quest_id and schedule_mode = 'poll';
end;
$$;

-- 決定した日程を取り消して、日程調整に戻す（参加者で調整するクエストのみ）
create or replace function public.reopen_schedule(p_quest_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_quest_leader(p_quest_id) then
    raise exception '日程を変更できるのは依頼主だけです' using errcode = '42501';
  end if;

  update public.quests
  set status = 'planning',
      start_date = null,
      end_date = null
  where id = p_quest_id and schedule_mode = 'poll' and status = 'scheduled';
end;
$$;

-- ---------------------------------------------------------------------
-- 関数の実行権限
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;

grant execute on function
  public.is_quest_member(uuid),
  public.is_quest_leader(uuid),
  public.can_view_quest(uuid),
  public.create_quest(uuid, text, text, public.schedule_mode, integer, date, date, jsonb),
  public.accept_quest(uuid),
  public.leave_quest(uuid),
  public.set_quest_recruiting(uuid, boolean),
  public.clear_quest(uuid),
  public.select_schedule_period(uuid, uuid),
  public.back_to_period_step(uuid),
  public.decide_schedule(uuid, uuid),
  public.reopen_schedule(uuid),
  public.join_guild_by_code(text)
to authenticated;

revoke execute on function public.date_responses_fill_quest() from authenticated;
