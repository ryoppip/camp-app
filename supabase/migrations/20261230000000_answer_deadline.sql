-- 日程調整の回答の期限
-- - 依頼主が「この日までに回答してね」という日付を決められる（なくてもよい）
-- - 期限は目安として画面と LINE の文面に出すだけで、過ぎても回答はできる
-- - 直せるのは依頼主だけ（quests の更新は quests_update_leader のポリシーで依頼主に限られている）

alter table public.quests add column answer_deadline date;

comment on column public.quests.answer_deadline is '日程調整の回答の期限（目安。過ぎても回答できる）';

grant update (answer_deadline) on public.quests to authenticated;
