-- =====================================================================
-- クエストの招待リンクとゲスト参加
-- - LINE で送るクエストのリンク（/q/<クエストID>/<ギルドの招待キー>）から、
--   ログインしていない人も名前だけで参加できる（Supabase の匿名ログイン＝ゲスト）
-- - リンクから参加すると、ギルドに入り、そのクエストを受注する
-- - ゲストができるのは、日程の回答と、ギルド・クエストを見ることだけ
--   （ギルドやクエストを作る、招待キーで参加する、ほかのクエストを受注することはできない）
-- - 受付終了・満員のクエストのリンクからは、ギルドにも入れない
-- =====================================================================

-- ゲスト（匿名ログイン）かどうか
create or replace function public.is_guest()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false);
$$;

-- ゲストによる作成・参加を止める（クエストの招待リンク経由の参加だけは通す）
create or replace function public.block_guest_writes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.is_guest()
    and coalesce(current_setting('app.via_quest_invite', true), '') <> 'on' then
    raise exception 'ゲストはこの操作ができません。アカウントを登録してください'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guilds_block_guest
  before insert on public.guilds
  for each row execute function public.block_guest_writes();

create trigger quests_block_guest
  before insert on public.quests
  for each row execute function public.block_guest_writes();

create trigger guild_members_block_guest
  before insert on public.guild_members
  for each row execute function public.block_guest_writes();

create trigger quest_members_block_guest
  before insert on public.quest_members
  for each row execute function public.block_guest_writes();

-- ---------------------------------------------------------------------
-- 招待リンクを開いたときの確認用（未ログインでも見られる）
-- クエストIDとギルドの招待キーが合っているときだけ返す
-- ---------------------------------------------------------------------
create or replace function public.preview_quest_invite(p_quest_id uuid, p_code text)
returns table (
  quest_id uuid,
  title text,
  description text,
  guild_name text,
  leader_name text,
  schedule_mode public.schedule_mode,
  status public.quest_status,
  recruiting boolean,
  capacity smallint,
  member_count integer,
  start_date date,
  end_date date,
  is_quest_member boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    q.id,
    q.title,
    q.description,
    g.name,
    (
      select p.display_name
      from public.quest_members qm
      join public.profiles p on p.id = qm.user_id
      where qm.quest_id = q.id and qm.role = 'leader'
      limit 1
    ),
    q.schedule_mode,
    q.status,
    q.recruiting,
    q.capacity,
    (select count(*)::integer from public.quest_members qm where qm.quest_id = q.id),
    q.start_date,
    q.end_date,
    exists (
      select 1 from public.quest_members qm
      where qm.quest_id = q.id and qm.user_id = (select auth.uid())
    )
  from public.quests q
  join public.guilds g on g.id = q.guild_id
  where q.id = p_quest_id
    and g.invite_code = public.normalize_invite_code(p_code);
$$;

-- ---------------------------------------------------------------------
-- 招待リンクから参加する：ギルドに入り、クエストを受注する
-- 受付中・定員に空きがあるときだけ。すでに受注していれば何もしない
-- ---------------------------------------------------------------------
create or replace function public.join_quest_by_invite(p_quest_id uuid, p_code text)
returns uuid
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

  -- 定員の判定が同時の参加で崩れないよう、クエストの行をロックする
  select q.* into v_quest
  from public.quests q
  join public.guilds g on g.id = q.guild_id
  where q.id = p_quest_id and g.invite_code = public.normalize_invite_code(p_code)
  for update of q;

  if not found then
    raise exception 'リンクが正しくないか、招待キーが変更されています' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.quest_members where quest_id = p_quest_id and user_id = v_user_id
  ) then
    return v_quest.guild_id;
  end if;

  if not v_quest.recruiting or v_quest.status = 'cleared' then
    raise exception 'このクエストの募集は終わりました' using errcode = 'P0001';
  end if;

  select count(*) into v_count from public.quest_members where quest_id = p_quest_id;
  if v_quest.capacity is not null and v_count >= v_quest.capacity then
    raise exception '定員に達しています' using errcode = 'P0001';
  end if;

  perform set_config('app.via_quest_invite', 'on', true);

  insert into public.guild_members (guild_id, user_id, role)
  values (v_quest.guild_id, v_user_id, 'member')
  on conflict (guild_id, user_id) do nothing;

  insert into public.quest_members (quest_id, user_id, role)
  values (p_quest_id, v_user_id, 'member');

  perform set_config('app.via_quest_invite', 'off', true);

  return v_quest.guild_id;
end;
$$;

-- ---------------------------------------------------------------------
-- アカウント削除：オーナー・依頼主はゲストではないメンバーにだけ引き継ぐ
-- ---------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  r record;
  v_next uuid;
begin
  if v_uid is null then
    raise exception 'ログインしていません' using errcode = 'P0001';
  end if;

  -- ギルドのオーナーを引き継ぐ
  for r in
    select guild_id from public.guild_members where user_id = v_uid and role = 'owner'
  loop
    select gm.user_id into v_next
    from public.guild_members gm
    join auth.users u on u.id = gm.user_id
    where gm.guild_id = r.guild_id and gm.user_id <> v_uid and not u.is_anonymous
    order by gm.joined_at, gm.user_id
    limit 1;

    if v_next is null then
      delete from public.guilds where id = r.guild_id;
    elsif not exists (
      select 1 from public.guild_members
      where guild_id = r.guild_id and user_id <> v_uid and role = 'owner'
    ) then
      update public.guild_members set role = 'owner'
      where guild_id = r.guild_id and user_id = v_next;
    end if;
  end loop;

  -- クエストの依頼主を引き継ぐ
  for r in
    select quest_id from public.quest_members where user_id = v_uid and role = 'leader'
  loop
    select qm.user_id into v_next
    from public.quest_members qm
    join auth.users u on u.id = qm.user_id
    where qm.quest_id = r.quest_id and qm.user_id <> v_uid and not u.is_anonymous
    order by qm.joined_at, qm.user_id
    limit 1;

    if v_next is null then
      delete from public.quests where id = r.quest_id;
    else
      update public.quest_members set role = 'leader'
      where quest_id = r.quest_id and user_id = v_next;
    end if;
  end loop;

  delete from auth.users where id = v_uid;
end;
$$;

-- ---------------------------------------------------------------------
-- 関数の実行権限
-- ---------------------------------------------------------------------
revoke execute on function public.is_guest() from public, anon;
revoke execute on function public.block_guest_writes() from public, anon, authenticated;
revoke execute on function public.join_quest_by_invite(uuid, text) from public, anon;
revoke execute on function public.preview_quest_invite(uuid, text) from public;

grant execute on function public.is_guest() to authenticated;
grant execute on function public.join_quest_by_invite(uuid, text) to authenticated;
grant execute on function public.preview_quest_invite(uuid, text) to anon, authenticated;
