-- 割り勘
-- - クエストに参加した人が、立て替えた費用（何に・いくら・誰が払った・誰で割る）を記録する
-- - 誰が誰にいくら渡せばいいかは、アプリが記録から計算する（DB には持たない）
-- - 追加・変更は DB の関数から（払った人と割る人が、このクエストの参加者か確かめる）
-- - 変更・削除は、記録した人・払った人・依頼主。1 つのクエストに 100 件まで

create table public.quest_expenses (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 40),
  amount integer not null check (amount between 1 and 10000000),
  paid_by uuid not null references public.profiles (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create index quest_expenses_quest_id_idx on public.quest_expenses (quest_id);

create table public.quest_expense_shares (
  expense_id uuid not null references public.quest_expenses (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  quest_id uuid not null references public.quests (id) on delete cascade,
  primary key (expense_id, user_id)
);

create index quest_expense_shares_quest_id_idx on public.quest_expense_shares (quest_id);

-- 払った人と割る人を確かめて、割る人を入れ直す（追加・変更の共通部分）
create or replace function public.check_expense_people(
  p_quest_id uuid,
  p_paid_by uuid,
  p_user_ids uuid[]
)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.quest_members where quest_id = p_quest_id and user_id = p_paid_by
  ) then
    raise exception '払った人は、このクエストに参加している人から選んでください' using errcode = 'P0001';
  end if;
  if p_user_ids is null or cardinality(p_user_ids) = 0 then
    raise exception '割る人を1人以上選んでください' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from unnest(p_user_ids) as u (id)
    where not exists (
      select 1 from public.quest_members m where m.quest_id = p_quest_id and m.user_id = u.id
    )
  ) then
    raise exception '割る人は、このクエストに参加している人から選んでください' using errcode = 'P0001';
  end if;
end;
$$;

-- 追加する（受注した人）
create or replace function public.add_quest_expense(
  p_quest_id uuid,
  p_title text,
  p_amount integer,
  p_paid_by uuid,
  p_user_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_quest_member(p_quest_id) then
    raise exception '記録できるのは、このクエストに参加している人だけです' using errcode = 'P0001';
  end if;
  if (select count(*) from public.quest_expenses where quest_id = p_quest_id) >= 100 then
    raise exception '割り勘の記録は100件までです' using errcode = 'P0001';
  end if;
  perform public.check_expense_people(p_quest_id, p_paid_by, p_user_ids);

  insert into public.quest_expenses (quest_id, title, amount, paid_by, created_by)
  values (p_quest_id, trim(p_title), p_amount, p_paid_by, auth.uid())
  returning id into v_id;

  insert into public.quest_expense_shares (expense_id, user_id, quest_id)
  select distinct v_id, u.id, p_quest_id from unnest(p_user_ids) as u (id);

  return v_id;
end;
$$;

-- 変更する（記録した人・払った人・依頼主）
create or replace function public.update_quest_expense(
  p_expense_id uuid,
  p_title text,
  p_amount integer,
  p_paid_by uuid,
  p_user_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.quest_expenses%rowtype;
begin
  select * into v_row from public.quest_expenses where id = p_expense_id;
  if not found
    or not public.is_quest_member(v_row.quest_id)
    or not (
      v_row.created_by = auth.uid()
      or v_row.paid_by = auth.uid()
      or public.is_quest_leader(v_row.quest_id)
    )
  then
    raise exception '変更できるのは、記録した人・払った人・依頼主だけです' using errcode = 'P0001';
  end if;
  perform public.check_expense_people(v_row.quest_id, p_paid_by, p_user_ids);

  update public.quest_expenses
  set title = trim(p_title), amount = p_amount, paid_by = p_paid_by
  where id = p_expense_id;

  delete from public.quest_expense_shares where expense_id = p_expense_id;
  insert into public.quest_expense_shares (expense_id, user_id, quest_id)
  select distinct p_expense_id, u.id, v_row.quest_id from unnest(p_user_ids) as u (id);
end;
$$;

alter table public.quest_expenses enable row level security;
alter table public.quest_expense_shares enable row level security;

-- 見る：ギルドのメンバー
create policy "quest_expenses_select_guild_member" on public.quest_expenses
  for select to authenticated
  using (public.can_view_quest(quest_id));

create policy "quest_expense_shares_select_guild_member" on public.quest_expense_shares
  for select to authenticated
  using (public.can_view_quest(quest_id));

-- 削除：記録した人・払った人・依頼主
create policy "quest_expenses_delete_owner_or_leader" on public.quest_expenses
  for delete to authenticated
  using (
    public.is_quest_member(quest_id)
    and (
      created_by = auth.uid()
      or paid_by = auth.uid()
      or public.is_quest_leader(quest_id)
    )
  );

revoke all on public.quest_expenses from anon, authenticated;
revoke all on public.quest_expense_shares from anon, authenticated;
grant select, delete on public.quest_expenses to authenticated;
grant select on public.quest_expense_shares to authenticated;

revoke execute on function public.check_expense_people(uuid, uuid, uuid[]) from public, anon, authenticated;
revoke execute on function public.add_quest_expense(uuid, text, integer, uuid, uuid[]) from public, anon;
revoke execute on function public.update_quest_expense(uuid, text, integer, uuid, uuid[]) from public, anon;
grant execute on function public.add_quest_expense(uuid, text, integer, uuid, uuid[]) to authenticated;
grant execute on function public.update_quest_expense(uuid, text, integer, uuid, uuid[]) to authenticated;
