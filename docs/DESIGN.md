# CAMP GUILD 設計書（v0.3）

> 「仲間と集まり、冒険を計画し、思い出を残そう。」

実装の基準となる設計書です。仕様の決定事項は「8. 決定した仕様」にまとめています。

**v0.3 の変更（2026-12-08）**：「村＝1回のキャンプ企画」をやめ、**ギルドの掲示板にクエスト（キャンプの募集）を貼り出し、行きたい人が受注して集まる**形に変えた。「村」はアプリ全体の拠点（ホーム画面）の名前になった。

---

## 1. 開始時のプロジェクト構成（2026-12-08 時点）

| 項目 | 状態 |
|---|---|
| リポジトリ | `CLAUDE.md` のみ（アプリのコードはまだない） |
| Git | `main` ブランチ、`origin` = github.com/ryoppip/camp-app |
| Node.js / npm | v24.14.0 / 11.9.0 |
| Docker | 未インストール → Supabase はローカルで動かさず、**クラウドの Supabase プロジェクトを開発用に使う** |
| Supabase / Vercel | 未作成（Phase 1 の最初に作成が必要） |

2026-12-11 時点：Phase 2 まで実装し、Vercel で公開済み（https://camp-app-kappa.vercel.app ）。Vercel の環境変数に `NEXT_PUBLIC_SUPABASE_URL` と `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` を設定している。

---

## 2. アプリ全体の設計

### 2.1 世界観と画面上の言葉

ハンティングゲームの「集会所」のような雰囲気を、**言葉と掲示板の見た目**で出す。色やフォントは落ち着いたアウトドアのまま、ゲームの用語は「名前」としてだけ使い、操作の説明は普通の言葉で書く。特定のゲームの名前・キャラクター・絵は使わない。

| 内部の概念 | 画面での呼び方 | 補足の言葉（初回やサブテキスト） |
|---|---|---|
| ホーム画面 | 村 | アプリの拠点。受注中のクエストと所属ギルドが並ぶ |
| グループ | ギルド | 仲間のグループ |
| 1回のキャンプの募集 | クエスト | ギルドの掲示板に貼る「依頼書」 |
| クエストを作った人 | 依頼主 | |
| 参加する | 受注する | 受注を取り消す＝参加をやめる |
| キャンプが終わった | クエストクリア | |
| 準備タスク・持ち物 | 準備 | 持ち物・買い出し |
| 写真・記録 | 思い出 | |

見た目：クエストは掲示板にピンで留めた紙（生成り色の依頼書）として表示し、受付の状態を「受付中 / 満員 / 締切 / クリア」のスタンプで示す。

### 2.2 技術構成

| レイヤー | 採用技術 | 理由・使い方 |
|---|---|---|
| フレームワーク | Next.js 16（App Router, cacheComponents）+ TypeScript | Server Components でデータを取得し、更新は Server Actions で行う |
| スタイル | Tailwind CSS v4 + shadcn/ui（Radix） | アクセシブルな部品を自分のデザインに合わせて調整できる |
| アイコン | lucide-react | 線が細く落ち着いたアイコン |
| 認証 | Supabase Auth（`@supabase/ssr`） | Cookie でセッションを管理し、`proxy.ts` で保護する |
| DB | Supabase PostgreSQL + RLS | アクセス制御はすべて DB 側で行う |
| ストレージ | Supabase Storage（非公開バケット） | 署名付き URL で表示し、アップロード前にブラウザで画像を圧縮する |
| 型 | `supabase gen types` で DB の型を自動生成 | |
| フォーム | zod + `useActionState` | クライアントとサーバーで同じスキーマを使う |
| デプロイ | Vercel | |

### 2.3 ディレクトリ構成

```
src/
  app/
    (auth)/login, signup            … ログイン・新規登録
    page.tsx                        … 未ログイン向けトップページ
    (app)/                          … ログインが必要なエリア（共通ヘッダー）
      home/                         … 村（ホーム）。ログイン済みで / を開くとここへ移動
      guilds/new                    … ギルド作成
      guilds/join                   … 招待キーの入力
      guilds/[guildId]              … ギルド（クエスト掲示板・メンバー・招待）
      guilds/[guildId]/quests/new   … クエストを貼り出す
      quests/[questId]/             … クエスト（下部タブの layout）
        page.tsx                    … 依頼書（詳細・受注）
        schedule/                   … 日程調整
        gear/                       … 持ち物・買い出し（Phase 3）
        site/                       … キャンプ場・予約（Phase 3）
        memories/                   … 思い出（Phase 4）
      me/                           … マイページ・設定
      join/[code]                   … 招待リンク（LINE で共有する用）。未ログインならログイン後に戻る
    auth/callback                   … 確認メール・OAuth からの戻り先
  components/ui                     … shadcn ベースの共通部品
  components/<feature>              … 機能ごとの部品（quest, form, app など）
  lib/supabase/{server,client,proxy,env}.ts
  lib/data/                         … DB の読み取り関数
  lib/validators.ts                 … zod スキーマ
  types/database.ts                 … DB の型
supabase/migrations/                … SQL マイグレーション（スキーマ・RLS）
```

### 2.4 デザインシステム

| トークン | 色 | 用途 |
|---|---|---|
| `forest` | `#2F4A3A`（深いフォレストグリーン） | メインボタン、ヘッダー、選択中の状態 |
| `forest-soft` | `#E6ECE7` | 選択した行、バッジの背景 |
| `sand` | `#E9DFCC`（ベージュ） | カード、セクションの背景 |
| `paper` | `#FAF8F3`（オフホワイト） | ページ背景 |
| `ember` | `#C8743A`（落ち着いたオレンジ） | 強調、未回答や要対応の印、依頼書のピン（使いすぎない） |
| `ink` | `#2B2B2B`（ダークグレー） | 本文 |

- 依頼書の紙は `#FFFAF0`、枠線は `#E2D6BF`、掲示板の下地は `#EFE4CC`。
- 日程回答の色は「◎ フォレスト / △ サンドの濃い色 / × グレー / 未回答 点線」とする。色だけに頼らず、記号でも区別できるようにする。
- フォントは本文に Noto Sans JP、クエスト名などの見出しにだけ明朝体（Shippori Mincho）を使い、少しだけ物語らしさを出す。
- 角丸は控えめ（8〜12px）にし、影は最小限にする。境界は余白と細い線で表現する。
- モバイルを優先する：幅 375px を基準に、主な操作は親指が届く画面下部に置く。
- パソコンでは画面を広く使う：ページの最大幅は 1152px（`max-w-6xl`）。ギルドと依頼書は2列（右に参加者・メンバー）、日程は 768px、入力フォームは 576px に収める。
- 村（ホーム）は画面いっぱいのキャンプ場の景色（`components/village/village-scene.tsx`）。空・山・森は画面に固定し、手前の草地・焚き火・テント（＝所属ギルド）だけがスクロールで動く。日本時間で朝・昼・夕方・夜の景色に変わる。動きは CSS のアニメーションだけで作り、「視差効果を減らす」設定では止める。

---

## 3. 画面一覧

| # | 画面 | パス | 主な要素 | Phase |
|---|---|---|---|---|
| 1 | ログイン・新規登録 | `/login` `/signup` | メールでのログイン、表示名の設定 | 1 |
| 2 | 村（ホーム） | `/home` | 受注中のクエスト、所属ギルド、作成・参加ボタン | 1 |
| 3 | ギルド | `/guilds/[id]` | クエスト掲示板（募集中と、クリアしたもの）、メンバー、招待キー・リンク | 1 |
| 4 | ギルド作成 | `/guilds/new` | 名前、説明 | 1 |
| 5 | ギルド参加 | `/guilds/join`, `/join/[code]` | キー入力 → ギルドを確認 → 参加 | 1 |
| 6 | クエストを貼り出す | `/guilds/[id]/quests/new` | クエスト名、日程の決め方（日程を決めて募集／参加者で日程調整）、日程か期間の候補、定員、依頼内容 | 2 |
| 7 | 依頼書 | `/quests/[id]` | 依頼書（依頼主・時期・定員・依頼内容）、受注ボタン、進み具合、次にやること、参加者、依頼主メニュー（受付の締切・再開、クリア） | 2 |
| 8 | 日程調整 | `/quests/[id]/schedule` | STEP 1（期間）と STEP 2（具体的な日付）、回答、集計の表。受注していない人は見るだけ | 2 |
| 9 | 持ち物・買い出し | `/quests/[id]/gear` | カテゴリ別のリスト、担当者、準備済みのチェック | 3 |
| 10 | キャンプ場・予約 | `/quests/[id]/site` | キャンプ場と予約の情報、外部リンク | 3 |
| 11 | 思い出 | `/quests/[id]/memories` | 写真のグリッド、記録やメモ | 4 |
| 12 | マイページ | `/me` | 表示名、アイコン、ログアウト | 1 |

### クエストの中の移動（モバイル）

画面下部に固定タブを置く（最大5つ）：**依頼書 / 日程 / 準備 / キャンプ場 / 思い出**

### クエストのライフサイクル

`日程調整中` → `日程決定` → `準備中` → `クリア`

- 「日程を決めて募集」したクエストは、日程調整を飛ばして `日程決定` から始まる。
- 受付（受注できるか）は状態とは別に持つ：依頼主が締め切る／再開する。定員に達すると自動で「満員」になる。
- クリアしたクエストは消さずに残し、ギルドの「クリアしたクエスト」に並べる。

---

## 4. データベース設計

### 4.1 ER 図

```mermaid
erDiagram
  profiles ||--o{ guild_members : ""
  guilds ||--o{ guild_members : ""
  guilds ||--o{ quests : ""
  quests ||--o{ quest_members : "受注"
  profiles ||--o{ quest_members : ""
  quests ||--o{ date_candidates : ""
  date_candidates ||--o{ date_candidates : "STEP1→STEP2"
  date_candidates ||--o{ date_responses : ""
  profiles ||--o{ date_responses : ""
  quests ||--o{ campsites : ""
  quests ||--o{ items : ""
  quests ||--o{ photos : ""
  quests ||--o{ memory_notes : ""
```

### 4.2 テーブル定義

**profiles**（`auth.users` と1対1。サインアップ時にトリガーで作成する）
| カラム | 型 | 備考 |
|---|---|---|
| id | uuid PK | = auth.users.id |
| display_name | text | |
| avatar_url | text null | |
| created_at | timestamptz | |

**guilds**
| カラム | 型 | 備考 |
|---|---|---|
| id | uuid PK | |
| name | text | |
| description | text null | |
| invite_code | text unique | 8文字。紛らわしい文字（0/O/1/I など）を除く。再発行できる |
| created_by | uuid → profiles | |
| created_at | timestamptz | |

**guild_members**
| カラム | 型 | 備考 |
|---|---|---|
| guild_id, user_id | PK（複合） | |
| role | enum `owner` / `member` | |
| joined_at | timestamptz | |

**quests**（ギルドの掲示板に貼るキャンプの募集）
| カラム | 型 | 備考 |
|---|---|---|
| id | uuid PK | |
| guild_id | uuid → guilds | |
| title | text | 1〜40文字。例：2027 春キャンプ |
| description | text null | 依頼内容（500文字まで） |
| schedule_mode | enum `fixed` / `poll` | 日程を決めて募集／参加者で日程調整 |
| status | enum `planning` / `scheduled` / `preparing` / `cleared` | |
| recruiting | boolean | 受注を受け付けているか（依頼主が切り替える） |
| capacity | smallint null | 定員（2〜50、依頼主を含む）。null は制限なし |
| schedule_step | smallint (1/2) | 日程調整の段階 |
| selected_period_id | uuid null → date_candidates | STEP 2 で絞り込んでいる期間 |
| start_date, end_date | date null | `fixed` では必須。`poll` では決まったら入れる |
| created_by | uuid → profiles | 依頼主 |
| created_at, updated_at | timestamptz | |

**quest_members**（受注した人。日程の回答対象もこのテーブルで決まる）
| カラム | 型 | 備考 |
|---|---|---|
| quest_id, user_id | PK（複合） | |
| role | enum `leader` / `member` | leader＝依頼主 |
| joined_at | timestamptz | |

**date_candidates**（STEP 1 の期間と STEP 2 の日付を1つのテーブルで扱う）
| カラム | 型 | 備考 |
|---|---|---|
| id | uuid PK | |
| quest_id | uuid → quests | |
| step | smallint (1/2) | |
| parent_id | uuid null → date_candidates | STEP 2 の日付がどの期間の中にあるか |
| label | text | 例：「12月前半」「1/11(土)〜12(日)」 |
| start_date, end_date | date null | 期間がはっきりしない候補は null にできる |
| sort_order | int | |
| created_at | timestamptz | |

**date_responses**
| カラム | 型 | 備考 |
|---|---|---|
| candidate_id, user_id | PK（複合） | 1人1候補につき1回答（upsert） |
| quest_id | uuid | RLS のため。トリガーで候補から埋める |
| answer | enum `yes`(◎) / `maybe`(△) / `no`(×) | |
| updated_at | timestamptz | |

未回答は「そのクエストを受注した人のうち、回答の行がない人」として計算する。

**campsites / items / photos / memory_notes**（Phase 3・4。`quest_id` でクエストにひもづける。項目は v0.2 の案のまま）

### 4.3 アクセス制御（RLS）

基本方針：**ギルドのメンバーは、そのギルドのクエストと受注の状況・日程の集計を見られる。日程への回答や準備の編集は、受注した人だけができる。**

- 判定には `SECURITY DEFINER` のヘルパー関数を使う
  - `is_guild_member(guild_id)`、`can_view_quest(quest_id)`、`is_quest_member(quest_id)`、`is_quest_leader(quest_id)`
- 招待コードでのギルド参加は RPC `join_guild_by_code(code)` だけで行う。
- 受注・受注の取り消し・受付の切り替え・クリア・日程の段階の変更は、すべて RPC（DB の関数）で行う。受注はクエストの行をロックしてから、ギルドのメンバーか・受付中か・定員に空きがあるかを確かめる。

| テーブル | SELECT | INSERT/UPDATE/DELETE |
|---|---|---|
| guilds | ギルドのメンバー | 作成：RPC／更新：owner |
| quests | ギルドのメンバー | 作成：RPC `create_quest`／更新：依頼主（直接はタイトルと依頼内容だけ）／削除：依頼主 |
| quest_members | ギルドのメンバー | RPC `accept_quest` / `leave_quest` だけ |
| date_candidates | ギルドのメンバー | 依頼主 |
| date_responses | ギルドのメンバー | 受注した本人の行だけ |
| campsites, items, memory_notes, photos | 受注した人 | 受注した人（削除は作成者か依頼主） |

- Storage：非公開バケット `quest-photos`。パスの先頭のフォルダ名（クエスト ID）を `is_quest_member()` で確認するポリシーにする。

---

## 5. 画面遷移図

```mermaid
flowchart TD
  L[ログイン・新規登録] --> H[村／ホーム]
  INV[/招待リンク /join/code/] -->|未ログインならログイン後に戻る| JC[参加の確認]
  H --> GN[ギルド作成] --> GD
  H --> GJ[招待キー入力] --> JC --> GD
  H --> GD[ギルド／クエスト掲示板]
  H --> ME[マイページ]
  GD --> QN[クエストを貼り出す] --> QD
  GD --> QD[依頼書]
  H -->|受注中のクエスト| QD
  subgraph クエスト（下部タブ）
    QD --- SC[日程調整]
    QD --- GE[持ち物・買い出し]
    QD --- ST[キャンプ場・予約]
    QD --- MM[思い出]
  end
```

---

## 6. 日程調整の詳しい仕様

日程の決め方はクエストを貼り出すときに選ぶ。

- **日程を決めて募集（fixed）**：初日と最終日を入れて貼り出す。日程調整の画面は決まった日程を表示するだけになる。
- **参加者で日程調整（poll）**：以下の流れで決める。回答できるのは受注した人だけ。

1. **貼り出すとき**：今日の日付から「◯月前半 / ◯月後半」を自動で提案する。依頼主は削除や、「2月」のような自由な候補の追加ができる。
2. **STEP 1（期間）**：受注した人は候補ごとに ◎ / △ / × をタップで選ぶ。
3. **集計**：候補ごとに「◎◯人 / △◯人 / ×◯人 / 未回答◯人」を横棒で表示する。◎ = 2点、△ = 1点の合計が最も高い候補に「有力」の印をつける。「候補ごと」と「メンバー×候補の表」を切り替えられる。
4. **STEP 2 へ進む**：依頼主が期間を選ぶと、その中で具体的な日付の候補を作れる。回答のしかたは STEP 1 と同じ。
5. **決定**：依頼主が日付を決めると、quests の start/end_date に記録し、status が `scheduled` になる。決め直すこともできる。
6. 未回答の人がいれば「◯人が未回答」と表示し、LINE で送れる共有用の文章をコピーできるようにする。
7. あとから受注した人も、その時点の候補に回答できる。受注を取り消した人の回答は集計から外れる。

---

## 7. MVP とロードマップ

### MVP（最初に友達に使ってもらえる状態）

**ギルドを作る → 招待リンクで友達が参加 → クエストを貼り出す → 行きたい人が受注 → 日程を決める**

### ロードマップ

| Phase | 内容 | 完了の条件 |
|---|---|---|
| 0. 準備 | Next.js の土台、Tailwind と shadcn、デザイントークン、Supabase と Vercel のプロジェクト作成 | 空のページが Vercel で公開されている |
| 1. 基本構造 | 認証、profiles、ギルドの作成・詳細、招待キーとリンクでの参加、マイページ | 2つのアカウントで同じギルドに入れる |
| 2. クエストと日程 | クエスト掲示板、貼り出し（2つの日程の決め方）、受注・定員・締切、STEP 1・2 の候補と回答、集計、日程の決定、クリア | 友達同士でクエストに集まり、日程を1つ決められる（**MVP**） |
| 3. 準備 | キャンプ場と予約、持ち物と買い出し | 誰が何を持ってくるかが受注した全員に見える |
| 4. 思い出 | 写真のアップロード（圧縮）、一覧、記録、クリアしたクエストの振り返り | キャンプ後に写真と記録を残せる |
| 5. 仕上げ | UI の磨き込み、エラー処理、RLS の確認テスト、OGP、PWA 化、公開 | 一般公開 |

拡張の候補（公開後）：回答状況のリアルタイム反映、LINE ログイン、通知、キャンプ場の地図、費用の割り勘、ギルドの「冒険の記録」年表、クエストの称号や実績。

---

## 8. 決定した仕様

| # | 論点 | 決定 |
|---|---|---|
| Q1 | ギルド外の人をクエストに呼べるか | 募集はギルドの中だけ。ギルド外の人は先にギルドへ招待する |
| Q2 | 誰がキャンプに参加するか | **（v0.3 で変更）** ギルド全員の自動参加はやめ、クエストを受注した人だけが参加者になる |
| Q3 | ログイン方法 | メールとパスワード＋Google ログイン |
| Q4 | 誰が編集できるか | 日程候補の編集・日程の決定・受付の締切・クリアは依頼主だけ。持ち物・キャンプ場・思い出は受注した人全員が編集できる |
| Q5 | STEP 2 の決め方 | 具体的な日付の候補でもう一度投票する |
| Q6 | 画面での用語 | 2.1 の表のとおり（ゲームの用語は名前としてだけ使い、操作の説明は普通の言葉にする） |
| Q7 | 日程の決め方（v0.3） | クエストごとに「日程を決めて募集」か「参加者で日程調整」を選べる |
| Q8 | 「村」の意味（v0.3） | アプリ全体の拠点（ホーム画面）の名前。データとしての村はなくした |

### 実装時に決めた補足

- 候補の「有力」は ◎ = 2点、△ = 1点 の合計が最も高い候補（同点はすべて）
- クエストの状態・受付・日程の段階は DB の関数経由でのみ変更できる。直接の更新はタイトルと依頼内容だけ
- 依頼主は受注を取り消せない（依頼主の交代は今後の課題）
- 定員は依頼主を含めた人数。締め切った後でも、依頼主が再開すれば再び受注できる
- クリアは日程が決まっているクエストだけできる
- アカウントはマイページから本人が削除できる（DB の関数 `delete_my_account`）。ギルドのオーナーは一番古くから参加しているメンバーに、クエストの依頼主は一番早く受注した人に引き継ぐ。ほかに誰もいなければ、そのギルドやクエストごと削除する
