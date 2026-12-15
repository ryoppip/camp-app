-- 招待リンクの画面で、キャンプ場の候補を見せる
-- - クエストIDとギルドの招待キーが合っているときだけ返す（preview_quest_invite と同じ条件）
-- - キャンプ場がまだ決まっていない（アンケート中）ときだけ返す
-- - 投票は参加したあとに submit_quest_answers で行う

create or replace function public.preview_quest_invite_campsites(p_quest_id uuid, p_code text)
returns table (id uuid, name text, url text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name, c.url
  from public.campsite_candidates c
  join public.quests q on q.id = c.quest_id
  join public.guilds g on g.id = q.guild_id
  where q.id = p_quest_id
    and g.invite_code = public.normalize_invite_code(p_code)
    and q.campsite_candidate_id is null
    and q.status <> 'cleared'
  order by c.sort_order, c.created_at;
$$;

revoke execute on function public.preview_quest_invite_campsites(uuid, text) from public;
grant execute on function public.preview_quest_invite_campsites(uuid, text) to anon, authenticated;
