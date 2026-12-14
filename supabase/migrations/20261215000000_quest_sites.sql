-- Phase 3：キャンプ場・予約
-- - クエストごとに 1 行。決まったキャンプ場（quests.campsite_candidate_id）の住所や予約の状況をまとめる
-- - 見るのはギルドのメンバー、書くのは受注した人（行がなければ作る）
-- - 依頼主は、アンケートをせずにキャンプ場を直接決められる（decide_campsite_direct）

create type public.booking_status as enum ('not_booked', 'booked', 'not_needed');

create table public.quest_sites (
  quest_id uuid primary key references public.quests (id) on delete cascade,
  address text check (address is null or char_length(address) <= 200),
  phone text check (phone is null or char_length(phone) <= 20),
  booking_status public.booking_status not null default 'not_booked',
  booked_by uuid references public.profiles (id) on delete set null,
  booking_ref text check (booking_ref is null or char_length(booking_ref) <= 50),
  price text check (price is null or char_length(price) <= 50),
  site_no text check (site_no is null or char_length(site_no) <= 30),
  check_in text check (check_in is null or char_length(check_in) <= 20),
  check_out text check (check_out is null or char_length(check_out) <= 20),
  notes text check (notes is null or char_length(notes) <= 500),
  updated_by uuid references public.profiles (id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now()
);

-- 予約した人はクエストを受注している人だけ。更新した人と日時を記録する
create or replace function public.check_quest_site()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.booked_by is not null and not exists (
    select 1 from public.quest_members
    where quest_id = new.quest_id and user_id = new.booked_by
  ) then
    raise exception '予約した人には、このクエストに参加している人を選んでください' using errcode = 'P0001';
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;

create trigger quest_sites_check
  before insert or update on public.quest_sites
  for each row execute function public.check_quest_site();

-- 受注を取り消したら、予約した人の欄を空ける
create or replace function public.release_quest_site()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.quest_sites
  set booked_by = null
  where quest_id = old.quest_id and booked_by = old.user_id;
  return old;
end;
$$;

create trigger quest_members_release_site
  after delete on public.quest_members
  for each row execute function public.release_quest_site();

alter table public.quest_sites enable row level security;

create policy "quest_sites_select_guild_member" on public.quest_sites
  for select to authenticated
  using (public.can_view_quest(quest_id));

create policy "quest_sites_insert_member" on public.quest_sites
  for insert to authenticated
  with check (public.is_quest_member(quest_id));

create policy "quest_sites_update_member" on public.quest_sites
  for update to authenticated
  using (public.is_quest_member(quest_id))
  with check (public.is_quest_member(quest_id));

revoke update on public.quest_sites from authenticated;
grant update (
  address, phone, booking_status, booked_by, booking_ref, price, site_no, check_in, check_out, notes
) on public.quest_sites to authenticated;

-- 依頼主が、アンケートをせずにキャンプ場を決める（候補に足して、そのまま決定する）
create or replace function public.decide_campsite_direct(p_quest_id uuid, p_name text, p_url text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_quest_leader(p_quest_id) then
    raise exception 'キャンプ場を決められるのは依頼主だけです' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 60 then
    raise exception 'キャンプ場の名前は60文字以内で入力してください' using errcode = '22023';
  end if;
  if p_url is not null and p_url <> '' and p_url !~ '^https?://' then
    raise exception 'URL は https:// から入力してください' using errcode = '22023';
  end if;

  -- 同じ名前の候補があればそれを使う
  select id into v_id from public.campsite_candidates
  where quest_id = p_quest_id and name = trim(p_name)
  limit 1;

  if v_id is null then
    insert into public.campsite_candidates (quest_id, name, url, sort_order)
    values (p_quest_id, trim(p_name), nullif(trim(coalesce(p_url, '')), ''), 1000)
    returning id into v_id;
  end if;

  update public.quests set campsite_candidate_id = v_id where id = p_quest_id;
  return v_id;
end;
$$;

revoke execute on function public.check_quest_site() from public, anon, authenticated;
revoke execute on function public.release_quest_site() from public, anon, authenticated;
revoke execute on function public.decide_campsite_direct(uuid, text, text) from public, anon;
grant execute on function public.decide_campsite_direct(uuid, text, text) to authenticated;
