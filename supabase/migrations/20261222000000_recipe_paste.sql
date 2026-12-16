-- レシピの材料を貼り付けで足す・消す
-- - 材料を自動で読み取れないページ（まとめ記事など）のレシピは、料理名・写真・リンクだけのカードになる
--   ページの材料の部分をコピーして貼り付けると、1 行ずつ材料として足せる
-- - 間違って入った行は、受注した人なら誰でも消せる。1 つのレシピの材料は 80 件まで

create or replace function public.add_quest_recipe_ingredients(
  p_recipe_id uuid,
  p_ingredients jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quest_id uuid;
  v_count integer;
  v_max integer;
begin
  select quest_id into v_quest_id from public.quest_recipes where id = p_recipe_id;
  if v_quest_id is null or not public.is_quest_member(v_quest_id) then
    raise exception '材料を足せるのは、このクエストに参加している人だけです' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_ingredients) <> 'array' or jsonb_array_length(p_ingredients) = 0 then
    raise exception '材料を読み取れませんでした' using errcode = 'P0001';
  end if;

  select count(*), coalesce(max(sort_order), 0) into v_count, v_max
  from public.quest_recipe_ingredients where recipe_id = p_recipe_id;
  if v_count + jsonb_array_length(p_ingredients) > 80 then
    raise exception '材料は1つのレシピに80件までです' using errcode = 'P0001';
  end if;

  insert into public.quest_recipe_ingredients (recipe_id, quest_id, name, amount, sort_order)
  select p_recipe_id, v_quest_id, x.e ->> 'name', nullif(x.e ->> 'amount', ''), v_max + x.ord::integer
  from jsonb_array_elements(p_ingredients) with ordinality as x (e, ord);
end;
$$;

revoke execute on function public.add_quest_recipe_ingredients(uuid, jsonb) from public, anon;
grant execute on function public.add_quest_recipe_ingredients(uuid, jsonb) to authenticated;

-- 材料を消す：受注した人
create policy "quest_recipe_ingredients_delete_member" on public.quest_recipe_ingredients
  for delete to authenticated
  using (public.is_quest_member(quest_id));

grant delete on public.quest_recipe_ingredients to authenticated;
