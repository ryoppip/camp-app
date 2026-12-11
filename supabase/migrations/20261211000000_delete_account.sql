-- =====================================================================
-- アカウントの削除（本人のみ）
-- =====================================================================
-- auth.users を消すと profiles → guild_members / quest_members / date_responses が
-- 連鎖して消える。その前に、本人が持っている役割を引き継ぐ。
--   - ギルドのオーナー：一番古くから参加しているメンバーに引き継ぐ。ほかに誰もいなければギルドごと削除
--   - クエストの依頼主：一番早く受注した人に引き継ぐ。ほかに誰もいなければクエストごと削除
-- 作成者（created_by）は on delete set null で空欄になる。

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
    select user_id into v_next
    from public.guild_members
    where guild_id = r.guild_id and user_id <> v_uid
    order by joined_at, user_id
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
    select user_id into v_next
    from public.quest_members
    where quest_id = r.quest_id and user_id <> v_uid
    order by joined_at, user_id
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

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
