-- 持ち物のテンプレをギルドごとに引き継ぐ
-- - クエストを作ると、同じギルドの直前のクエスト（持ち物があるもの）の持ち物リストをそのまま入れる
--   （追加・削除した結果を引き継ぐ。担当は参加者が違うので引き継がない）
-- - そのギルドで初めてのクエストなら、これまでどおり必須の持ち物（39件）を入れる
-- - 入れたものは is_preset（参加している人なら誰でも削除できる）

create or replace function public.add_preset_quest_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev uuid;
begin
  select q.id into v_prev
  from public.quests q
  where q.guild_id = new.guild_id
    and q.id <> new.id
    and exists (select 1 from public.quest_items i where i.quest_id = q.id)
  order by q.created_at desc
  limit 1;

  if v_prev is not null then
    insert into public.quest_items (quest_id, kind, category, name, quantity, is_preset, sort_order, created_by)
    select new.id, i.kind, i.category, i.name, i.quantity, true,
      (row_number() over (order by i.kind, i.sort_order, i.created_at) - 1000)::integer,
      new.created_by
    from public.quest_items i
    where i.quest_id = v_prev
    order by i.kind, i.sort_order, i.created_at
    limit 200;
    return new;
  end if;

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

revoke execute on function public.add_preset_quest_items() from public, anon, authenticated;
