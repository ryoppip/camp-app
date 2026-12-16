-- 買い出しのレシピ
-- - レシピサイト（クックパッド・クラシル・デリッシュキッチン）の URL から、料理名・写真・材料を取り込む
--   （ページの読み取りはアプリのサーバーで行い、取り込んだ結果を add_quest_recipe で保存する）
-- - 材料には「買った」のチェックがあり、受注した人なら誰でも付け外しできる
-- - 削除は取り込んだ人か依頼主。1 つのクエストに 20 件、1 つのレシピの材料は 80 件まで

create table public.quest_recipes (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 100),
  url text not null check (url ~ '^https://' and char_length(url) <= 500),
  image_url text check (image_url is null or (image_url ~ '^https://' and char_length(image_url) <= 1000)),
  servings text check (servings is null or char_length(servings) <= 30),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create index quest_recipes_quest_id_idx on public.quest_recipes (quest_id);

create table public.quest_recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.quest_recipes (id) on delete cascade,
  quest_id uuid not null references public.quests (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  amount text check (amount is null or char_length(amount) <= 40),
  sort_order integer not null default 0,
  is_done boolean not null default false
);

create index quest_recipe_ingredients_recipe_id_idx on public.quest_recipe_ingredients (recipe_id);

-- レシピを取り込む（材料も一緒に）。受注した人だけ
create or replace function public.add_quest_recipe(
  p_quest_id uuid,
  p_title text,
  p_url text,
  p_image_url text,
  p_servings text,
  p_ingredients jsonb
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
    raise exception 'レシピを取り込めるのは、このクエストに参加している人だけです' using errcode = 'P0001';
  end if;
  if (select count(*) from public.quest_recipes where quest_id = p_quest_id) >= 20 then
    raise exception 'レシピは20件までです' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_ingredients) <> 'array' or jsonb_array_length(p_ingredients) > 80 then
    raise exception '材料を読み取れませんでした' using errcode = 'P0001';
  end if;

  insert into public.quest_recipes (quest_id, title, url, image_url, servings, created_by)
  values (p_quest_id, p_title, p_url, p_image_url, p_servings, auth.uid())
  returning id into v_id;

  insert into public.quest_recipe_ingredients (recipe_id, quest_id, name, amount, sort_order)
  select v_id, p_quest_id, x.e ->> 'name', nullif(x.e ->> 'amount', ''), x.ord::integer
  from jsonb_array_elements(p_ingredients) with ordinality as x (e, ord);

  return v_id;
end;
$$;

alter table public.quest_recipes enable row level security;
alter table public.quest_recipe_ingredients enable row level security;

-- 見る：ギルドのメンバー
create policy "quest_recipes_select_guild_member" on public.quest_recipes
  for select to authenticated
  using (public.can_view_quest(quest_id));

create policy "quest_recipe_ingredients_select_guild_member" on public.quest_recipe_ingredients
  for select to authenticated
  using (public.can_view_quest(quest_id));

-- 削除：取り込んだ人か依頼主
create policy "quest_recipes_delete_owner_or_leader" on public.quest_recipes
  for delete to authenticated
  using (
    public.is_quest_member(quest_id)
    and (created_by = auth.uid() or public.is_quest_leader(quest_id))
  );

-- 材料の「買った」：受注した人
create policy "quest_recipe_ingredients_update_member" on public.quest_recipe_ingredients
  for update to authenticated
  using (public.is_quest_member(quest_id))
  with check (public.is_quest_member(quest_id));

revoke all on public.quest_recipes from anon, authenticated;
revoke all on public.quest_recipe_ingredients from anon, authenticated;
grant select, delete on public.quest_recipes to authenticated;
grant select on public.quest_recipe_ingredients to authenticated;
grant update (is_done) on public.quest_recipe_ingredients to authenticated;

revoke execute on function public.add_quest_recipe(uuid, text, text, text, text, jsonb) from public, anon;
grant execute on function public.add_quest_recipe(uuid, text, text, text, text, jsonb) to authenticated;
