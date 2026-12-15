-- 持ち物の初期設定（必須の持ち物）
-- - クエストを作ると、必須の持ち物が自動でリストに入る（これから作るクエストだけ）
-- - 必須の持ち物（is_preset）は、クエストに参加している人なら誰でも削除できる
-- - 「個人の持ち物」は各自で用意するもの。担当者と準備済みのチェックは持たない

alter table public.quest_items
  add column is_preset boolean not null default false;

-- 担当者のチェックに「個人の持ち物は担当なし・チェックなし」を加える
create or replace function public.check_quest_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.category = '個人の持ち物' then
    new.assignee_id := null;
    new.is_done := false;
  end if;
  if new.assignee_id is not null and not exists (
    select 1 from public.quest_members
    where quest_id = new.quest_id and user_id = new.assignee_id
  ) then
    raise exception '担当にできるのは、このクエストに参加している人だけです' using errcode = 'P0001';
  end if;
  if tg_op = 'INSERT' and (
    select count(*) from public.quest_items where quest_id = new.quest_id
  ) >= 200 then
    raise exception '持ち物は200件までです' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and new.assignee_id is distinct from old.assignee_id then
    -- 担当が変わったら準備済みのチェックは外す
    new.is_done := case when new.assignee_id is null then new.is_done else false end;
  end if;
  return new;
end;
$$;

-- 必須の持ち物を入れられるのは DB の関数だけ（利用者が is_preset を付けて追加することはできない）
drop policy "quest_items_insert_member" on public.quest_items;
create policy "quest_items_insert_member" on public.quest_items
  for insert to authenticated
  with check (public.is_quest_member(quest_id) and created_by = auth.uid() and not is_preset);

-- 削除：追加した人か依頼主。必須の持ち物は参加している人なら誰でも
drop policy "quest_items_delete_owner_or_leader" on public.quest_items;
create policy "quest_items_delete_owner_or_leader" on public.quest_items
  for delete to authenticated
  using (
    public.is_quest_member(quest_id)
    and (created_by = auth.uid() or is_preset or public.is_quest_leader(quest_id))
  );

-- クエストを作ったら、必須の持ち物を入れる
create or replace function public.add_preset_quest_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.quest_items (quest_id, kind, category, name, is_preset, sort_order, created_by)
  select new.id, 'gear', p.e ->> 0, p.e ->> 1, true, (p.ord - 1000)::integer, new.created_by
  from jsonb_array_elements('[
      ["テント・寝泊まり用品","テント"],
      ["テント・寝泊まり用品","グランドシート"],
      ["テント・寝泊まり用品","ペグ・ハンマー"],
      ["テント・寝泊まり用品","寝袋（シュラフ）"],
      ["テント・寝泊まり用品","マット"],
      ["テント・寝泊まり用品","ランタン"],
      ["テント・寝泊まり用品","テーブル"],
      ["テント・寝泊まり用品","チェア"],
      ["調理・食事用品","BBQコンロ・焚き火台"],
      ["調理・食事用品","炭・薪"],
      ["調理・食事用品","着火剤・ライター"],
      ["調理・食事用品","トング"],
      ["調理・食事用品","包丁・まな板"],
      ["調理・食事用品","鍋・フライパン"],
      ["調理・食事用品","食器・お皿"],
      ["調理・食事用品","箸・スプーン"],
      ["調理・食事用品","コップ"],
      ["調理・食事用品","クーラーボックス"],
      ["調理・食事用品","保冷剤"],
      ["調理・食事用品","調味料"],
      ["調理・食事用品","アルミホイル・ラップ"],
      ["清掃・衛生用品","ゴミ袋"],
      ["清掃・衛生用品","ウェットティッシュ"],
      ["清掃・衛生用品","ティッシュ"],
      ["清掃・衛生用品","キッチンペーパー"],
      ["清掃・衛生用品","食器用洗剤"],
      ["清掃・衛生用品","スポンジ"],
      ["清掃・衛生用品","タオル"],
      ["清掃・衛生用品","トイレットペーパー"],
      ["個人の持ち物","着替え・下着"],
      ["個人の持ち物","防寒着"],
      ["個人の持ち物","雨具"],
      ["個人の持ち物","歯ブラシ"],
      ["個人の持ち物","洗面用具"],
      ["個人の持ち物","財布"],
      ["個人の持ち物","スマホ"],
      ["個人の持ち物","充電器"],
      ["個人の持ち物","モバイルバッテリー"],
      ["個人の持ち物","常備薬"]
    ]'::jsonb) with ordinality as p (e, ord);
  return new;
end;
$$;

create trigger quests_add_preset_items
  after insert on public.quests
  for each row execute function public.add_preset_quest_items();

revoke execute on function public.add_preset_quest_items() from public, anon, authenticated;
