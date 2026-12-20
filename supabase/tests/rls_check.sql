-- =====================================================================
-- 権限（RLS）の確認テスト
-- Supabase の SQL Editor に貼って実行する。最後に「結果」の表が出る。
-- テスト用のユーザー・ギルド・クエストを作って確かめ、終わったら全部取り消す
-- （データベースには何も残らない）。
--
-- 登場人物
--   A：ギルド1のオーナー、クエスト1の依頼主
--   B：ギルド1のメンバー、クエスト1を受注
--   D：ギルド1のメンバー、クエスト1は受注していない（後半で B のクエスト2を受注）
--   C：別のギルド（ギルド2）の人。ギルド1とは関係ない
--   E：ゲスト（匿名ログイン）
--   anon：ログインしていない人
-- =====================================================================

drop table if exists pg_temp.rls_results;
create temp table rls_results (
  no integer,
  "テスト" text,
  "期待" text,
  "結果" text,
  ok text
);

do $$
declare
  v_admin text := current_user;
  v_a uuid := gen_random_uuid();
  v_b uuid := gen_random_uuid();
  v_c uuid := gen_random_uuid();
  v_d uuid := gen_random_uuid();
  v_e uuid := gen_random_uuid();
  v_g1 uuid;
  v_g2 uuid;
  v_code text;
  v_q1 uuid;
  v_q2 uuid;
  v_q3 uuid;
  v_site_a uuid;
  v_site_b uuid;
  v_cand uuid;
  v_item_a uuid;
  v_item_b uuid;
  v_recipe uuid;
  v_ing uuid;
  v_exp_a uuid;
  n integer;
  r jsonb := '[]'::jsonb;
  i integer := 0;
  v_err text;
begin
  begin
    -- -----------------------------------------------------------------
    -- 準備（管理者として）
    -- -----------------------------------------------------------------
    insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, is_anonymous, created_at, updated_at)
    values
      (v_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-a@example.invalid', '{"display_name":"テストA"}', false, now(), now()),
      (v_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-b@example.invalid', '{"display_name":"テストB"}', false, now(), now()),
      (v_c, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-c@example.invalid', '{"display_name":"テストC"}', false, now(), now()),
      (v_d, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-d@example.invalid', '{"display_name":"テストD"}', false, now(), now()),
      (v_e, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, '{"display_name":"テストE"}', true, now(), now());

    -- ログインしている状態をまねる関数（テストの最後に取り消される）
    create function public._rls_login(p_uid uuid, p_anon boolean default false)
    returns void language plpgsql as $f$
    begin
      perform set_config('request.jwt.claims',
        json_build_object('sub', p_uid, 'role', 'authenticated', 'is_anonymous', p_anon)::text, true);
      perform set_config('role', 'authenticated', true);
    end;
    $f$;
    create function public._rls_logout(p_admin text)
    returns void language plpgsql as $f$
    begin
      perform set_config('role', p_admin, true);
      perform set_config('request.jwt.claims', '', true);
    end;
    $f$;

    perform public._rls_login(v_a);
    v_g1 := public.create_guild('RLSテスト ギルド1', null);
    v_q1 := public.create_quest(
      v_g1, 'RLSテスト クエスト1', null, 'poll', null, null, null,
      '[{"label":"2月後半","start_date":"2027-02-16","end_date":"2027-02-28"}]'::jsonb,
      '[]'::jsonb
    );
    insert into public.quest_items (quest_id, name) values (v_q1, 'テント') returning id into v_item_a;
    insert into public.memory_notes (quest_id, body) values (v_q1, 'たのしかった');
    insert into public.quest_sites (quest_id, notes) values (v_q1, 'メモ');
    insert into public.quest_photos (quest_id, path, thumb_path, width, height)
    values (v_q1, v_q1 || '/a.jpg', v_q1 || '/a_t.jpg', 100, 100);
    perform public._rls_logout(v_admin);

    perform public._rls_login(v_c);
    v_g2 := public.create_guild('RLSテスト ギルド2', null);
    perform public._rls_logout(v_admin);

    select invite_code into v_code from public.guilds where id = v_g1;
    select id into v_cand from public.date_candidates where quest_id = v_q1 limit 1;

    perform public._rls_login(v_b);
    perform public.join_guild_by_code(v_code);
    perform public.accept_quest(v_q1);
    perform public._rls_logout(v_admin);

    perform public._rls_login(v_d);
    perform public.join_guild_by_code(v_code);
    perform public._rls_logout(v_admin);

    -- A：レシピと割り勘を記録する（B が受注した後）
    perform public._rls_login(v_a);
    v_recipe := public.add_quest_recipe(
      v_q1, 'カレー', 'https://example.com/r', null, '4人分',
      '[{"name":"玉ねぎ","amount":"1個"}]'::jsonb
    );
    select id into v_ing from public.quest_recipe_ingredients where recipe_id = v_recipe;
    v_exp_a := public.add_quest_expense(v_q1, 'キャンプ場代', 4000, v_a, array[v_a, v_b]);
    insert into public.campsite_candidates (quest_id, name) values (v_q1, 'Aの候補') returning id into v_site_a;
    perform public._rls_logout(v_admin);

    -- -----------------------------------------------------------------
    -- C（関係ないギルドの人）：ギルド1のものは何も見えない・書けない
    -- -----------------------------------------------------------------
    perform public._rls_login(v_c);

    select count(*) into n from public.guilds where id = v_g1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：ギルドが見えない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    select count(*) into n from public.guild_members where guild_id = v_g1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：メンバー一覧が見えない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    select count(*) into n from public.profiles where id = v_a;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：プロフィールが見えない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    select count(*) into n from public.quests where id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：クエストが見えない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    select count(*) into n from public.date_candidates where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：日程の候補が見えない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    select count(*) into n from public.quest_items where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：持ち物が見えない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    select count(*) into n from public.quest_sites where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：予約の情報が見えない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    select count(*) into n from public.quest_photos where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：写真の一覧が見えない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    select count(*) into n from public.memory_notes where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：ひとことが見えない', 'e', '0件', 'a', n || '件', 'ok', n = 0);

    v_err := null;
    begin
      insert into public.quest_items (quest_id, name) values (v_q1, 'あやしい持ち物');
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：持ち物を追加できない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '追加できてしまった'), 'ok', v_err is not null);

    v_err := null;
    begin
      perform public.accept_quest(v_q1);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：クエストを受注できない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '受注できてしまった'), 'ok', v_err is not null);

    v_err := null;
    begin
      insert into storage.objects (bucket_id, name, owner_id) values ('quest-photos', v_q1 || '/c.jpg', v_c::text);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：写真をアップロードできない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, 'アップロードできてしまった'), 'ok', v_err is not null);
    select count(*) into n from public.quest_recipes where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：レシピが見えない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    select count(*) into n from public.quest_recipe_ingredients where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：レシピの材料が見えない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    select count(*) into n from public.quest_expenses where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：割り勘が見えない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    select count(*) into n from public.quest_expense_shares where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：割り勘の割る人が見えない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    v_err := null;
    begin
      perform public.add_quest_expense(v_q1, 'あやしい費用', 100, v_c, array[v_c]);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：割り勘を記録できない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '記録できてしまった'), 'ok', v_err is not null);
    v_err := null;
    begin
      perform public.add_quest_recipe(v_q1, 'あやしい料理', 'https://example.com/x', null, null, '[]'::jsonb);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：レシピを取り込めない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '取り込めてしまった'), 'ok', v_err is not null);
    select count(*) into n from public.quest_item_ideas where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '他のギルドの人：あると便利なものが見えない', 'e', '0件', 'a', n || '件', 'ok', n = 0);

    perform public._rls_logout(v_admin);

    -- -----------------------------------------------------------------
    -- D（同じギルドだが受注していない）：見られるが、書けない
    -- -----------------------------------------------------------------
    perform public._rls_login(v_d);

    select count(*) into n from public.quests where id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'ギルドの仲間（未受注）：クエストが見える', 'e', '1件', 'a', n || '件', 'ok', n = 1);
    select count(*) into n from public.quest_items where id = v_item_a;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'ギルドの仲間（未受注）：持ち物が見える', 'e', '1件', 'a', n || '件', 'ok', n = 1);

    v_err := null;
    begin
      insert into public.quest_items (quest_id, name) values (v_q1, 'ランタン');
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'ギルドの仲間（未受注）：持ち物を追加できない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '追加できてしまった'), 'ok', v_err is not null);

    v_err := null;
    begin
      insert into public.memory_notes (quest_id, body) values (v_q1, 'こっそり');
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'ギルドの仲間（未受注）：ひとことを書けない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '書けてしまった'), 'ok', v_err is not null);

    update public.quest_sites set notes = '書き換え' where quest_id = v_q1;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'ギルドの仲間（未受注）：予約の情報を変えられない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    select count(*) into n from public.quest_expenses where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'ギルドの仲間（未受注）：割り勘が見える', 'e', '1件', 'a', n || '件', 'ok', n = 1);
    v_err := null;
    begin
      perform public.add_quest_expense(v_q1, '飲み物', 500, v_a, array[v_a]);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'ギルドの仲間（未受注）：割り勘を記録できない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '記録できてしまった'), 'ok', v_err is not null);
    update public.quest_recipe_ingredients set is_done = true where id = v_ing;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'ギルドの仲間（未受注）：材料の「買った」を付けられない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    delete from public.quests where id = v_q1;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'ギルドの仲間（未受注）：クエストを削除できない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    delete from public.quest_item_ideas where quest_id = v_q1;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'ギルドの仲間（未受注）：あると便利なものを消せない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    v_err := null;
    begin
      insert into public.campsite_candidates (quest_id, name) values (v_q1, 'こっそり候補');
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'ギルドの仲間（未受注）：キャンプ場を提案できない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '提案できてしまった'), 'ok', v_err is not null);

    perform public._rls_logout(v_admin);

    -- -----------------------------------------------------------------
    -- B（受注した人）：書けるが、依頼主だけの操作や他人の分はできない
    -- -----------------------------------------------------------------
    perform public._rls_login(v_b);

    v_err := null;
    begin
      insert into public.quest_items (quest_id, name) values (v_q1, '寝袋') returning id into v_item_b;
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：持ち物を追加できる', 'e', '追加できる', 'a', coalesce('拒否：' || v_err, '追加できた'), 'ok', v_err is null);

    v_err := null;
    begin
      update public.quest_items set assignee_id = v_d where id = v_item_a;
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：受注していない人を担当にできない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '担当にできてしまった'), 'ok', v_err is not null);

    v_err := null;
    begin
      update public.quest_items set created_by = v_b where id = v_item_a;
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：持ち物の「追加した人」を書き換えられない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '書き換えられてしまった'), 'ok', v_err is not null);

    delete from public.quest_items where id = v_item_a;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：他人が追加した持ち物を削除できない', 'e', '0件', 'a', n || '件', 'ok', n = 0);

    update public.quests set title = '乗っ取り' where id = v_q1;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：クエスト名を変えられない（依頼主だけ）', 'e', '0件', 'a', n || '件', 'ok', n = 0);

    v_err := null;
    begin
      perform public.decide_campsite_direct(v_q1, 'どこか', null);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：キャンプ場を決められない（依頼主だけ）', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '決められてしまった'), 'ok', v_err is not null);

    v_err := null;
    begin
      insert into public.date_responses (candidate_id, user_id, answer) values (v_cand, v_a, 'no');
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：他人の日程の回答を書けない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '書けてしまった'), 'ok', v_err is not null);

    v_err := null;
    begin
      insert into storage.objects (bucket_id, name, owner_id) values ('quest-photos', v_q1 || '/b.jpg', v_b::text);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：写真をアップロードできる', 'e', 'できる', 'a', coalesce('拒否：' || v_err, 'できた'), 'ok', v_err is null);
    v_err := null;
    begin
      perform public.add_quest_expense(v_q1, '買い出し', 3000, v_b, array[v_a, v_b]);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：割り勘を記録できる', 'e', 'できる', 'a', coalesce('拒否：' || v_err, 'できた'), 'ok', v_err is null);
    v_err := null;
    begin
      perform public.add_quest_expense(v_q1, '飲み物', 500, v_d, array[v_a, v_b]);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：受注していない人を「払った人」にできない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '記録できてしまった'), 'ok', v_err is not null);
    v_err := null;
    begin
      perform public.add_quest_expense(v_q1, '飲み物', 500, v_b, array[v_b, v_d]);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：受注していない人を「割る人」にできない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '記録できてしまった'), 'ok', v_err is not null);
    v_err := null;
    begin
      perform public.update_quest_expense(v_exp_a, '書き換え', 1, v_b, array[v_b]);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：他人の割り勘の記録を直せない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '直せてしまった'), 'ok', v_err is not null);
    delete from public.quest_expenses where id = v_exp_a;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：他人の割り勘の記録を消せない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    update public.quest_recipe_ingredients set is_done = true where id = v_ing;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：材料の「買った」を付けられる', 'e', '1件', 'a', n || '件', 'ok', n = 1);
    delete from public.quest_recipes where id = v_recipe;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：他人が取り込んだレシピを削除できない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    delete from public.quests where id = v_q1;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：クエストを削除できない（依頼主とオーナーだけ）', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    v_err := null;
    begin
      insert into public.campsite_candidates (quest_id, name) values (v_q1, 'Bの提案') returning id into v_site_b;
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：キャンプ場を提案できる', 'e', 'できる', 'a', coalesce('拒否：' || v_err, 'できた'), 'ok', v_err is null);
    v_err := null;
    begin
      insert into public.campsite_candidates (quest_id, name, created_by) values (v_q1, 'なりすまし', v_a);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：他人の名前で提案できない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '提案できてしまった'), 'ok', v_err is not null);
    delete from public.campsite_candidates where id = v_site_a;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：依頼主が出した候補を消せない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    delete from public.campsite_candidates where id = v_site_b;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '受注した人：自分の提案は消せる', 'e', '1件', 'a', n || '件', 'ok', n = 1);

    perform public._rls_logout(v_admin);

    -- -----------------------------------------------------------------
    -- A（依頼主）：他人の持ち物も削除できる
    -- -----------------------------------------------------------------
    perform public._rls_login(v_a);
    delete from public.quest_items where id = v_item_b;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '依頼主：受注した人の持ち物を削除できる', 'e', '1件', 'a', n || '件', 'ok', n = 1);
    select count(*) into n from public.quest_item_ideas where quest_id = v_q1 and name = '寝袋';
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '削除した持ち物は、あると便利なものに入る', 'e', '1件', 'a', n || '件', 'ok', n = 1);
    v_err := null;
    begin
      insert into public.quest_item_ideas (quest_id, kind, category, name) values (v_q1, 'gear', 'その他', 'こっそり');
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '依頼主：あると便利なものに直接は追加できない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '追加できてしまった'), 'ok', v_err is not null);
    delete from public.quest_item_ideas where quest_id = v_q1 and name = '寝袋';
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '依頼主：あると便利なものから消せる', 'e', '1件', 'a', n || '件', 'ok', n = 1);
    delete from public.quests where id = v_q1;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '依頼主：クエストを削除できる', 'e', '1件', 'a', n || '件', 'ok', n = 1);
    perform public._rls_logout(v_admin);

    -- -----------------------------------------------------------------
    -- クエストを削除した後：思い出はギルドに残る
    -- -----------------------------------------------------------------
    perform public._rls_login(v_d);
    select count(*) into n from public.memory_notes where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '削除後・ギルドの仲間：ひとことが残っていて見える', 'e', '1件', 'a', n || '件', 'ok', n = 1);
    select count(*) into n from public.quest_photos where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '削除後・ギルドの仲間：写真が残っていて見える', 'e', '1件', 'a', n || '件', 'ok', n = 1);
    select count(*) into n from public.memory_albums where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '削除後・ギルドの仲間：アルバム（題名と日程）が見える', 'e', '1件', 'a', n || '件', 'ok', n = 1);
    select count(*) into n from public.quest_expenses where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '削除後：割り勘はクエストと一緒に消える', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    delete from public.memory_notes where quest_id = v_q1;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '削除後・ギルドの仲間：他人のひとことを消せない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    perform public._rls_logout(v_admin);

    perform public._rls_login(v_c);
    select count(*) into n from public.memory_albums where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '削除後・他のギルドの人：アルバムが見えない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    select count(*) into n from public.memory_notes where quest_id = v_q1;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '削除後・他のギルドの人：ひとことが見えない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    perform public._rls_logout(v_admin);

    -- -----------------------------------------------------------------
    -- ギルドを抜ける・外す、ギルドの設定
    -- B がクエスト2を貼り出し、D が受注した状態で確かめる
    -- -----------------------------------------------------------------
    perform public._rls_login(v_b);
    v_q2 := public.create_quest(
      v_g1, 'RLSテスト クエスト2', null, 'poll', null, null, null,
      '[{"label":"3月前半","start_date":"2027-03-01","end_date":"2027-03-15"}]'::jsonb,
      '[]'::jsonb
    );
    perform public._rls_logout(v_admin);
    perform public._rls_login(v_d);
    perform public.accept_quest(v_q2);

    delete from public.guild_members where guild_id = v_g1 and user_id = v_d;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'メンバー：直接の削除では抜けられない（関数を使う）', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    v_err := null;
    begin
      perform public.leave_guild(v_g1, v_b);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'メンバー：他の人をギルドから外せない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '外せてしまった'), 'ok', v_err is not null);
    update public.guilds set name = '乗っ取り' where id = v_g1;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'メンバー：ギルド名を変えられない（オーナーだけ）', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    perform public._rls_logout(v_admin);

    perform public._rls_login(v_a);
    v_err := null;
    begin
      perform public.leave_guild(v_g1);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'オーナー：自分はギルドを抜けられない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '抜けられてしまった'), 'ok', v_err is not null);
    update public.guilds set name = 'RLSテスト ギルド1（改）', description = '説明' where id = v_g1;
    get diagnostics n = row_count;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'オーナー：ギルド名と説明を変えられる', 'e', '1件', 'a', n || '件', 'ok', n = 1);
    v_err := null;
    begin
      update public.guilds set invite_code = 'AAAAAAAA' where id = v_g1;
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'オーナー：招待キーを直接は書き換えられない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '書き換えられてしまった'), 'ok', v_err is not null);
    v_err := null;
    begin
      perform public.leave_guild(v_g1, v_b);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'オーナー：B をギルドから外せる', 'e', '外せる', 'a', coalesce('拒否：' || v_err, '外せた'), 'ok', v_err is null);
    perform public._rls_logout(v_admin);

    select count(*) into n from public.guild_members where guild_id = v_g1 and user_id = v_b;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '外した後：B はギルドのメンバーではない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    select count(*) into n from public.quest_members where quest_id = v_q2 and user_id = v_b;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '外した後：B の受注も外れている', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    select count(*) into n from public.quest_members where quest_id = v_q2 and user_id = v_d and role = 'leader';
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '外した後：クエスト2の依頼主は D に引き継がれる', 'e', '1件', 'a', n || '件', 'ok', n = 1);

    perform public._rls_login(v_d);
    v_err := null;
    begin
      perform public.leave_guild(v_g1);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '引き継げる人がいない依頼主：抜けられない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '抜けられてしまった'), 'ok', v_err is not null);

    -- 日帰り（デイキャンプ）のクエスト
    v_q3 := public.create_quest(
      v_g1, 'RLSテスト 日帰り', null, 'fixed', null, '2027-03-06', '2027-03-08',
      '[]'::jsonb, '[]'::jsonb, true
    );
    select count(*) into n from public.quests
    where id = v_q3 and is_day_trip and start_date = '2027-03-06' and end_date = '2027-03-06';
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '日帰り：日程は 1 日になる', 'e', '1件', 'a', n || '件', 'ok', n = 1);
    select count(*) into n from public.quest_items where quest_id = v_q3 and name = '寝袋（シュラフ）';
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '日帰り：寝袋は最初の持ち物に入らない', 'e', '0件', 'a', n || '件', 'ok', n = 0);
    select count(*) into n from public.quest_item_ideas where quest_id = v_q3 and name = '寝袋（シュラフ）';
    i := i + 1; r := r || jsonb_build_object('no', i, 't', '日帰り：寝袋はあると便利なものに入る', 'e', '1件', 'a', n || '件', 'ok', n = 1);
    perform public._rls_logout(v_admin);

    -- -----------------------------------------------------------------
    -- E（ゲスト）：ギルドを作れない
    -- -----------------------------------------------------------------
    perform public._rls_login(v_e, true);
    v_err := null;
    begin
      perform public.create_guild('ゲストのギルド', null);
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'ゲスト：ギルドを作れない', 'e', '拒否', 'a', coalesce('拒否：' || v_err, '作れてしまった'), 'ok', v_err is not null);
    perform public._rls_logout(v_admin);

    -- -----------------------------------------------------------------
    -- anon（ログインしていない人）：何も見えない
    -- -----------------------------------------------------------------
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    perform set_config('role', 'anon', true);
    v_err := null;
    n := null;
    begin
      select count(*) into n from public.quests where id = v_q1;
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'ログインしていない人：クエストが見えない', 'e', '0件か拒否', 'a', coalesce('拒否：' || v_err, n || '件'), 'ok', v_err is not null or n = 0);
    v_err := null;
    n := null;
    begin
      select count(*) into n from public.profiles;
    exception when others then v_err := sqlerrm;
    end;
    i := i + 1; r := r || jsonb_build_object('no', i, 't', 'ログインしていない人：プロフィールが見えない', 'e', '0件か拒否', 'a', coalesce('拒否：' || v_err, n || '件'), 'ok', v_err is not null or n = 0);
    perform public._rls_logout(v_admin);

    -- ここまでのデータを全部取り消す
    raise exception using errcode = 'P9999', message = 'rollback';
  exception
    when sqlstate 'P9999' then null;
    when others then
      i := i + 1;
      r := r || jsonb_build_object('no', i, 't', '（テストの途中でエラー）', 'e', '-', 'a', sqlerrm, 'ok', false);
  end;

  insert into rls_results
  select (x ->> 'no')::int, x ->> 't', x ->> 'e', x ->> 'a',
         case when (x ->> 'ok')::boolean then '✅' else '❌' end
  from jsonb_array_elements(r) as x;
end;
$$;

select * from rls_results order by no;
