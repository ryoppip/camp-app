-- 受付の締め切り（依頼主が手で締め切る機能）をやめる
-- - 定員に達すると自動で「満員」になるので、手で締め切る必要はない
-- - 今締め切っているクエストは、受付中に戻す（quests.recruiting と set_quest_recruiting は残すが、アプリからは使わない）

update public.quests
set recruiting = true
where recruiting = false;
