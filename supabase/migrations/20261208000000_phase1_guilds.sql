-- =====================================================================
-- Phase 1: プロフィール・ギルド・ギルドメンバー
-- 設計: docs/DESIGN.md 4章
-- =====================================================================

-- ---------------------------------------------------------------------
-- 共通: updated_at を自動更新する
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 招待コード: 紛らわしい文字（0/O/1/I）を除いた32文字から8文字
-- 32 は 256 の約数なので、バイト値の剰余で偏りなく選べる
-- ---------------------------------------------------------------------
create or replace function public.generate_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(8);
  code text := '';
begin
  for i in 0..7 loop
    code := code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return code;
end;
$$;

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 30),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- サインアップ時にプロフィールを作る（表示名はメタデータ → Google の氏名 → メールの@より前）
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(
      coalesce(
        nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
        nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
        nullif(split_part(new.email, '@', 1), ''),
        'メンバー'
      ),
      30
    )
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- guilds
-- ---------------------------------------------------------------------
create type public.guild_role as enum ('owner', 'member');

create table public.guilds (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  description text check (char_length(description) <= 300),
  invite_code text not null unique default public.generate_invite_code(),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger guilds_set_updated_at
  before update on public.guilds
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- guild_members
-- ---------------------------------------------------------------------
create table public.guild_members (
  guild_id uuid not null references public.guilds (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.guild_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (guild_id, user_id)
);

create index guild_members_user_id_idx on public.guild_members (user_id);

-- ---------------------------------------------------------------------
-- RLS 用のヘルパー（SECURITY DEFINER: ポリシーが自分自身を参照し続けて止まらなくなるのを防ぐ）
-- ---------------------------------------------------------------------
create or replace function public.is_guild_member(p_guild_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.guild_members
    where guild_id = p_guild_id and user_id = (select auth.uid())
  );
$$;

create or replace function public.is_guild_owner(p_guild_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.guild_members
    where guild_id = p_guild_id and user_id = (select auth.uid()) and role = 'owner'
  );
$$;

-- 自分と同じギルドに所属しているユーザーか
create or replace function public.shares_guild_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.guild_members mine
    join public.guild_members theirs on theirs.guild_id = mine.guild_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user_id
  );
$$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.guilds enable row level security;
alter table public.guild_members enable row level security;

-- profiles: 自分と、同じギルドの仲間だけ見られる。更新は自分だけ。作成はトリガーのみ
create policy "profiles_select_self_or_guildmates" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.shares_guild_with(id));

create policy "profiles_update_self" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- guilds: メンバーだけ見られる。更新・削除はオーナー。作成は create_guild() 経由のみ
create policy "guilds_select_member" on public.guilds
  for select to authenticated
  using (public.is_guild_member(id));

create policy "guilds_update_owner" on public.guilds
  for update to authenticated
  using (public.is_guild_owner(id))
  with check (public.is_guild_owner(id));

create policy "guilds_delete_owner" on public.guilds
  for delete to authenticated
  using (public.is_guild_owner(id));

-- guild_members: 同じギルドのメンバーだけ見られる。追加は RPC 経由のみ
-- 削除: メンバーは自分で抜けられる（オーナーを除く）。オーナーは他のメンバーを外せる
create policy "guild_members_select_member" on public.guild_members
  for select to authenticated
  using (public.is_guild_member(guild_id));

create policy "guild_members_delete_self_or_owner" on public.guild_members
  for delete to authenticated
  using (
    (user_id = (select auth.uid()) and role <> 'owner')
    or (user_id <> (select auth.uid()) and public.is_guild_owner(guild_id))
  );

-- ---------------------------------------------------------------------
-- RPC
-- ---------------------------------------------------------------------

-- ギルドを作り、作成者をオーナーとして登録する
create or replace function public.create_guild(p_name text, p_description text default null)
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

  insert into public.guilds (name, description, created_by)
  values (trim(p_name), nullif(trim(p_description), ''), v_user_id)
  returning id into v_guild_id;

  insert into public.guild_members (guild_id, user_id, role)
  values (v_guild_id, v_user_id, 'owner');

  return v_guild_id;
end;
$$;

-- 招待コードを正規化する（小文字・空白・ハイフンを許容）
create or replace function public.normalize_invite_code(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[\s-]', '', 'g'));
$$;

-- 参加前の確認画面用: コードからギルドの概要を返す（メンバーでなくても見られる）
create or replace function public.preview_guild_by_code(p_code text)
returns table (
  id uuid,
  name text,
  description text,
  member_count integer,
  is_member boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    g.id,
    g.name,
    g.description,
    (select count(*)::integer from public.guild_members m where m.guild_id = g.id),
    exists (
      select 1 from public.guild_members m
      where m.guild_id = g.id and m.user_id = (select auth.uid())
    )
  from public.guilds g
  where g.invite_code = public.normalize_invite_code(p_code)
    and (select auth.uid()) is not null;
$$;

-- 招待コードでギルドに参加する（すでにメンバーなら何もしない）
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

-- 招待コードを作り直す（オーナーのみ）。古いコードは使えなくなる
create or replace function public.regenerate_guild_invite_code(p_guild_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if not public.is_guild_owner(p_guild_id) then
    raise exception '招待キーを再発行できるのはオーナーだけです' using errcode = '42501';
  end if;

  update public.guilds
  set invite_code = public.generate_invite_code()
  where id = p_guild_id
  returning invite_code into v_code;

  return v_code;
end;
$$;

-- ---------------------------------------------------------------------
-- 関数の実行権限: 未ログイン（anon）には開放しない
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;

grant execute on function
  public.is_guild_member(uuid),
  public.is_guild_owner(uuid),
  public.shares_guild_with(uuid),
  public.create_guild(text, text),
  public.normalize_invite_code(text),
  public.preview_guild_by_code(text),
  public.join_guild_by_code(text),
  public.regenerate_guild_invite_code(uuid)
to authenticated;

-- トリガー専用の関数は直接呼べないようにする
revoke execute on function public.handle_new_user() from authenticated;
revoke execute on function public.generate_invite_code() from authenticated;
