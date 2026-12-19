-- =====================================================================
-- ギルドを抜ける・メンバーを外す / ギルドの更新は名前と説明だけ
-- =====================================================================
-- ギルドを抜けると、そのギルドのクエストの受注も外れる（持ち物の担当・キャンプ場の予約した人は
-- 既存のトリガーで外れる）。依頼主を務めるクエストは、一番早く受注した人（ゲストを除く）に
-- 引き継ぐ。引き継げる人がいなければ抜けられない（先にクエストを削除してもらう）。
-- 割り勘の記録と、写真・ひとことは残す。

create or replace function public.leave_guild(p_guild_id uuid, p_user_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_target uuid := coalesce(p_user_id, v_uid);
  v_role public.guild_role;
  r record;
  v_next uuid;
begin
  if v_uid is null then
    raise exception 'ログインしていません' using errcode = '42501';
  end if;

  select role into v_role
  from public.guild_members
  where guild_id = p_guild_id and user_id = v_target;
  if v_role is null then
    raise exception 'このギルドのメンバーではありません' using errcode = 'P0002';
  end if;

  if v_target = v_uid then
    if v_role = 'owner' then
      raise exception 'オーナーはギルドを抜けられません' using errcode = 'P0001';
    end if;
  else
    if not public.is_guild_owner(p_guild_id) then
      raise exception 'メンバーを外せるのはオーナーだけです' using errcode = '42501';
    end if;
    if v_role = 'owner' then
      raise exception 'オーナーは外せません' using errcode = 'P0001';
    end if;
  end if;

  -- 依頼主を務めるクエストを引き継ぐ
  for r in
    select q.id, q.title
    from public.quest_members qm
    join public.quests q on q.id = qm.quest_id
    where q.guild_id = p_guild_id and qm.user_id = v_target and qm.role = 'leader'
  loop
    select qm.user_id into v_next
    from public.quest_members qm
    join auth.users u on u.id = qm.user_id
    where qm.quest_id = r.id and qm.user_id <> v_target and not u.is_anonymous
    order by qm.joined_at, qm.user_id
    limit 1;

    if v_next is null then
      raise exception '「%」を引き継げる参加者がいません。先にクエストを削除してください', r.title
        using errcode = 'P0001';
    end if;

    update public.quest_members set role = 'leader'
    where quest_id = r.id and user_id = v_next;
  end loop;

  delete from public.quest_members qm
  using public.quests q
  where q.id = qm.quest_id and q.guild_id = p_guild_id and qm.user_id = v_target;

  delete from public.guild_members
  where guild_id = p_guild_id and user_id = v_target;
end;
$$;

revoke execute on function public.leave_guild(uuid, uuid) from public, anon;
grant execute on function public.leave_guild(uuid, uuid) to authenticated;

-- 直接の削除だと受注が残るので、抜ける・外すは leave_guild だけにする
drop policy if exists "guild_members_delete_self_or_owner" on public.guild_members;

-- ギルドを直接更新できるのは名前と説明だけ（招待キーは regenerate_guild_invite_code で）
revoke update on public.guilds from authenticated;
grant update (name, description) on public.guilds to authenticated;
