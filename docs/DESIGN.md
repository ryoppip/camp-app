# CAMP GUILD 設計書（v0.2）

> 「仲間と集まり、冒険を計画し、思い出を残そう。」

実装の基準となる設計書です。仕様の決定事項は「8. 決定した仕様」にまとめています。

---

## 1. 開始時のプロジェクト構成（2026-12-08 時点）

| 項目 | 状態 |
|---|---|
| リポジトリ | `CLAUDE.md` のみ（アプリのコードはまだない） |
| Git | `main` ブランチ、`origin` = github.com/ryoppip/camp-app |
| Node.js / npm | v24.14.0 / 11.9.0 |
| Docker | 未インストール → Supabase はローカルで動かさず、**クラウドの Supabase プロジェクトを開発用に使う** |
| Supabase / Vercel | 未作成（Phase 1 の最初に作成が必要） |

---

## 2. アプリ全体の設計

### 2.1 世界観と画面上の言葉

ゲームの用語は「名前」としてだけ使い、操作の説明は普通の言葉で書く。初めて使う人も迷わないことを優先する。

| 内部の概念 | 画面での呼び方 | 補足の言葉（初回やサブテキスト） |
|---|---|---|
| グループ | ギルド | 仲間のグループ |
| 1回のキャンプ企画 | 村 | 例：「2027 春キャンプ」 |
| 準備タスク・持ち物 | 準備（クエスト） | 持ち物・買い出し |
| 写真・記録 | 思い出 | |

### 2.2 技術構成

| レイヤー | 採用技術 | 理由・使い方 |
|---|---|---|
| フレームワーク | Next.js（App Router）+ TypeScript | Server Components でデータを取得し、更新は Server Actions で行う |
| スタイル | Tailwind CSS + shadcn/ui（Radix） | アクセシブルな部品を自分のデザインに合わせて調整できる |
| アイコン | lucide-react | 線が細く落ち着いたアイコン |
| 認証 | Supabase Auth（`@supabase/ssr`） | Cookie でセッションを管理し、middleware で保護する |
| DB | Supabase PostgreSQL + RLS | アクセス制御はすべて DB 側で行う |
| ストレージ | Supabase Storage（非公開バケット） | 署名付き URL で表示し、アップロード前にブラウザで画像を圧縮する |
| 型 | `supabase gen types` で DB の型を自動生成 | |
| フォーム | react-hook-form + zod | クライアントとサーバーで同じスキーマを使う |
| デプロイ | Vercel | |

### 2.3 ディレクトリ構成（案）

```
src/
  app/
    (auth)/login, signup            … ログイン・新規登録
    page.tsx                        … 未ログイン向けトップページ
    (app)/                          … ログインが必要なエリア（共通ヘッダー）
      home/                         … ホーム（ギルド一覧）。ログイン済みで / を開くとここへ移動
      guilds/new                    … ギルド作成
      guilds/join                   … 招待キーの入力
      guilds/[guildId]              … ギルド詳細
      guilds/[guildId]/villages/new … 村の作成
      villages/[villageId]/         … 村（下部タブの layout）
        page.tsx                    … ダッシュボード
        schedule/                   … 日程調整
        members/                    … 参加者
        site/                       … キャンプ場・予約
        gear/                       … 持ち物・買い出し
        memories/                   … 思い出
      me/                           … マイページ・設定
      join/[code]                   … 招待リンク（LINE で共有する用）。未ログインならログイン後に戻る
    auth/callback                   … 確認メール・OAuth からの戻り先
  components/ui                     … shadcn ベースの共通部品
  components/<feature>              … 機能ごとの部品
  lib/supabase/{server,client,middleware}.ts
  lib/validators                    … zod スキーマ
  types/database.ts                 … 自動生成した型
supabase/migrations/                … SQL マイグレーション（スキーマ・RLS）
```

### 2.4 デザインシステム

| トークン | 色 | 用途 |
|---|---|---|
| `forest` | `#2F4A3A`（深いフォレストグリーン） | メインボタン、ヘッダー、選択中の状態 |
| `forest-soft` | `#E6ECE7` | 選択した行、バッジの背景 |
| `sand` | `#E9DFCC`（ベージュ） | カード、セクションの背景 |
| `paper` | `#FAF8F3`（オフホワイト） | ページ背景 |
| `ember` | `#C8743A`（落ち着いたオレンジ） | 強調、未回答や要対応の印（使いすぎない） |
| `ink` | `#2B2B2B`（ダークグレー） | 本文 |

- 日程回答の色は「◎ フォレスト / △ サンドの濃い色 / × グレー / 未回答 点線」とする。色だけに頼らず、記号でも区別できるようにする。
- フォントは本文に Noto Sans JP、村名などの見出しにだけ落ち着いた明朝体（Shippori Mincho など）を使い、少しだけ物語らしさを出す。
- 角丸は控えめ（8〜12px）にし、影は最小限にする。境界は余白と細い線で表現する。
- モバイルを優先する：幅 375px を基準に、主な操作は親指が届く画面下部に置く。

---

## 3. 画面一覧

| # | 画面 | パス | 主な要素 | Phase |
|---|---|---|---|---|
| 1 | ログイン・新規登録 | `/login` `/signup` | メールでのログイン、表示名の設定 | 1 |
| 2 | ホーム | `/home` | 所属ギルドのカード、進行中の村へのショートカット、作成・参加ボタン | 1 |
| 3 | ギルド詳細 | `/guilds/[id]` | 説明、メンバー、招待キー・リンク、村一覧（進行中と過去を分けて表示） | 1 |
| 4 | ギルド作成 | `/guilds/new` | 名前、説明 | 1 |
| 5 | ギルド参加 | `/guilds/join`, `/join/[code]` | キー入力 → ギルドを確認 → 参加 | 1 |
| 6 | 村の作成 | `/guilds/[id]/villages/new` | 村名、メモ、日程候補のテンプレート（あとから編集できる） | 2 |
| 7 | 村ダッシュボード | `/villages/[id]` | 状態のステップ表示、次にやること、日程・参加者・準備の進み具合 | 2 |
| 8 | 日程調整 | `/villages/[id]/schedule` | STEP 1（期間）と STEP 2（具体的な日付）、回答、集計の表 | 2 |
| 9 | 参加者 | `/villages/[id]/members` | 参加確定・未定・不参加、回答の状況 | 3 |
| 10 | キャンプ場・予約 | `/villages/[id]/site` | キャンプ場と予約の情報、外部リンク | 3 |
| 11 | 持ち物・買い出し | `/villages/[id]/gear` | カテゴリ別のリスト、担当者、準備済みのチェック | 3 |
| 12 | 思い出 | `/villages/[id]/memories` | 写真のグリッド、記録やメモ、キャンプの基本情報 | 4 |
| 13 | マイページ | `/me` | 表示名、アイコン、ログアウト | 1 |

### 村の中の移動（モバイル）

画面下部に固定タブを置く（最大5つ）：**概要 / 日程 / 準備 / キャンプ場 / 思い出**
参加者の画面には、概要と日程からたどれるようにする（概要のアバターの列をタップすると開く）。

### 村のライフサイクル

村は次の順に進む：`計画中（日程調整）` → `日程決定` → `準備中` → `キャンプ終了（思い出）`

- 状態によってダッシュボードの主な表示が変わる（例：計画中は日程の集計、終了後は思い出が主役になる）。
- 終了後も村は消さずに残し、ギルド詳細の「これまでの村」に年表として並べる。

---

## 4. データベース設計

### 4.1 ER 図

```mermaid
erDiagram
  profiles ||--o{ guild_members : ""
  guilds ||--o{ guild_members : ""
  guilds ||--o{ villages : ""
  villages ||--o{ village_members : ""
  profiles ||--o{ village_members : ""
  villages ||--o{ date_candidates : ""
  date_candidates ||--o{ date_candidates : "STEP1→STEP2"
  date_candidates ||--o{ date_responses : ""
  profiles ||--o{ date_responses : ""
  villages ||--o{ campsites : ""
  villages ||--o{ items : ""
  villages ||--o{ photos : ""
  villages ||--o{ memory_notes : ""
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

**villages**
| カラム | 型 | 備考 |
|---|---|---|
| id | uuid PK | |
| guild_id | uuid → guilds | |
| name | text | 例：2027 春キャンプ |
| description | text null | |
| status | enum `planning` / `scheduled` / `preparing` / `finished` | |
| schedule_step | smallint (1/2) | 日程調整の段階 |
| start_date, end_date | date null | 日程が決まったら入れる |
| invite_code | text unique null | 村ごとの招待（※確認事項 Q1） |
| created_by | uuid → profiles | 企画者 |
| created_at | timestamptz | |

**village_members**（村の参加者。日程の回答対象もこのテーブルで決まる）
| カラム | 型 | 備考 |
|---|---|---|
| village_id, user_id | PK（複合） | |
| role | enum `organizer` / `member` | |
| attendance | enum `undecided` / `going` / `not_going` | 参加の確定状況 |
| joined_at | timestamptz | |

**date_candidates**（STEP 1 の期間と STEP 2 の日付を1つのテーブルで扱う）
| カラム | 型 | 備考 |
|---|---|---|
| id | uuid PK | |
| village_id | uuid → villages | |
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
| answer | enum `yes`(◎) / `maybe`(△) / `no`(×) | |
| comment | text null | 例：「土曜の午後からなら」 |
| updated_at | timestamptz | |

未回答は「その村の参加者のうち、回答の行がない人」として計算する。集計はビュー `date_candidate_summary` で出す。

**campsites**（村ごとに複数持てる。候補のキャンプ場を比べることも想定）
| カラム | 型 | 備考 |
|---|---|---|
| id | uuid PK | |
| village_id | uuid → villages | |
| name, address | text | |
| official_url, reservation_url | text null | |
| is_selected | boolean | 最終的に選んだキャンプ場 |
| reserved_on | date null | 予約した日 |
| check_in_at, check_out_at | timestamptz null | |
| reserved_by | uuid null → profiles | 予約した人 |
| reservation_number | text null | |
| price | integer null | 円 |
| notes | text null | |

**items**（持ち物と買い出しを1つのテーブルで扱う）
| カラム | 型 | 備考 |
|---|---|---|
| id | uuid PK | |
| village_id | uuid → villages | |
| kind | enum `gear` / `shopping` | |
| category | text | 例：寝具、調理、焚き火、食材 |
| name | text | |
| quantity | text null | 例：「2張」「500g」 |
| assignee_id | uuid null → profiles | 担当者（空なら担当者なし） |
| is_done | boolean | 準備済み・購入済み |
| sort_order | int | |
| created_at | timestamptz | |

**photos**
| カラム | 型 | 備考 |
|---|---|---|
| id | uuid PK | |
| village_id | uuid → villages | |
| uploaded_by | uuid → profiles | |
| storage_path | text | `{village_id}/{uuid}.webp` |
| caption | text null | |
| taken_at | timestamptz null | 写真の撮影日時（EXIF）から取得する |
| width, height | int | 一覧の並びを崩さないために使う |
| created_at | timestamptz | |

**memory_notes**（キャンプの記録やひとことメモ）
| カラム | 型 | 備考 |
|---|---|---|
| id | uuid PK | |
| village_id | uuid → villages | |
| author_id | uuid → profiles | |
| body | text | |
| created_at | timestamptz | |

### 4.3 アクセス制御（RLS）

基本方針：**同じギルドのメンバーはそのギルドを見られる。村の中のデータは、その村の参加者だけが見られる。**

- 判定には `SECURITY DEFINER` のヘルパー関数を使う（RLS のポリシーが自分自身を参照し続けて止まらなくなるのを防ぐため）
  - `is_guild_member(guild_id)`、`is_village_member(village_id)`、`is_village_organizer(village_id)`
- 招待コードでの参加は RPC `join_guild_by_code(code)` / `join_village_by_code(code)` だけで行う。参加前の人はギルドを読めないので、コードで検索してメンバーを追加する処理は DB の関数の中で行う。`guild_members` への INSERT は直接許可しない。
- 主なポリシー

| テーブル | SELECT | INSERT/UPDATE/DELETE |
|---|---|---|
| guilds | ギルドのメンバー | 作成：ログインしている人（作成者を owner として登録）／更新：owner |
| villages | ギルドのメンバー（一覧には出す） | 作成：ギルドのメンバー／更新：村の企画者 |
| village_members | 村の参加者 | 自分の attendance：本人／その他：企画者 |
| date_candidates | 村の参加者 | 企画者 |
| date_responses | 村の参加者 | 本人の行だけ |
| campsites, items, memory_notes, photos | 村の参加者 | 村の参加者（削除は作成者か企画者） |

- Storage：非公開バケット `village-photos`。パスの先頭のフォルダ名（村 ID）を `is_village_member()` で確認するポリシーにする。

---

## 5. 画面遷移図

```mermaid
flowchart TD
  L[ログイン・新規登録] --> H[ホーム／ギルド一覧]
  INV[/招待リンク /join/code/] -->|未ログインならログイン後に戻る| JC[参加の確認]
  H --> GN[ギルド作成] --> GD
  H --> GJ[招待キー入力] --> JC --> GD
  H --> GD[ギルド詳細]
  H --> ME[マイページ]
  GD --> VN[村の作成] --> VD
  GD --> VD[村ダッシュボード]
  H -->|進行中の村| VD
  subgraph 村（下部タブ）
    VD --- SC[日程調整]
    VD --- GE[持ち物・買い出し]
    VD --- ST[キャンプ場・予約]
    VD --- MM[思い出]
    VD --> MB[参加者]
    SC --> MB
  end
```

---

## 6. 日程調整の詳しい仕様

1. **村の作成時**：今日の日付から「◯月前半 / ◯月後半」を4〜6個自動で提案する。企画者は追加・編集・削除や、「2月」のような自由な候補の追加ができる。
2. **STEP 1（期間）**：参加者は候補ごとに ◎ / △ / × をタップで選ぶ。1画面ですべての候補に答えられるようにする。
3. **集計**：候補ごとに「◎◯人 / △◯人 / ×◯人 / 未回答◯人」を横棒で表示する。行をタップすると誰がどう答えたかが分かる。人数が多い順に「有力」の印をつける。
   - 表示の切り替え：「候補ごと」と「メンバー×候補の表（伝助のような一覧表）」
4. **STEP 2 へ進む**：企画者が有力な期間を選ぶと、その期間の中で具体的な日付の候補（例：「1/11(土)〜12(日)」）を作れるようになる。回答のしかたは STEP 1 と同じ。
5. **決定**：企画者が日付を決めると、villages の start/end_date に記録し、status が `scheduled` になる。
6. 未回答の人がいれば、ダッシュボードに「◯人が未回答」と表示する。LINE で催促しやすいように、共有用の文章をコピーできるボタンをつける。

---

## 7. MVP とロードマップ

### MVP（最初に友達に使ってもらえる状態）

**ギルドを作る → 招待リンクで友達が参加 → 村を作る → 大まかな期間で日程調整 → 回答を集計して見る**

この流れを最初に完成させ、実際の友達グループに試してもらう。持ち物管理と思い出はその後に作る。

### ロードマップ

| Phase | 内容 | 完了の条件 |
|---|---|---|
| 0. 準備 | Next.js の土台、Tailwind と shadcn、デザイントークン、Supabase と Vercel のプロジェクト作成 | 空のページが Vercel で公開されている |
| 1. 基本構造 | 認証、profiles、ギルドの作成・詳細、招待キーとリンクでの参加、マイページ | 2つのアカウントで同じギルドに入れる |
| 2. 村と日程 | 村の作成とダッシュボード、STEP 1・2 の候補と回答、集計、日程の決定 | 友達同士で日程を1つ決められる（**MVP**） |
| 3. 準備 | 参加者の管理、キャンプ場と予約、持ち物と買い出し | 誰が何を持ってくるかが全員に見える |
| 4. 思い出 | 写真のアップロード（圧縮）、一覧、記録、過去の村の振り返り | キャンプ後に写真と記録を残せる |
| 5. 仕上げ | UI の磨き込み、エラー処理、RLS の確認テスト、OGP、PWA 化、公開 | 一般公開 |

拡張の候補（公開後）：回答状況のリアルタイム反映、LINE ログイン、通知、キャンプ場の地図、費用の割り勘、ギルドの「冒険の記録」年表。

---

## 8. 決定した仕様（2026-12-08 確定）

| # | 論点 | 決定 |
|---|---|---|
| Q1 | ギルド外の人を村に招待できるか | MVP ではギルドのメンバーだけ。村ごとの招待キーは後で追加する（テーブルは最初から対応） |
| Q2 | ギルドのメンバーは村に自動で参加するか | 村を作るとギルド全員が参加者（undecided）になる。来ない人は「不参加」にする |
| Q3 | ログイン方法 | メールとパスワード＋Google ログイン |
| Q4 | 誰が編集できるか | 日程候補の編集と日程の決定は企画者だけ。持ち物・キャンプ場・思い出は参加者全員が編集できる |
| Q5 | STEP 2 の決め方 | 具体的な日付の候補でもう一度投票する |
| Q6 | 画面での用語 | 2.1 の表のとおり（「村」「ギルド」は名前としてだけ使い、操作の説明は普通の言葉にする） |

### 実装時に決めた補足（Phase 2）

- あとからギルドに参加した人は、そのギルドの終了していない村にも参加者（未定）として加わる
- 「今回は不参加」にした人は、日程の集計と未回答の数に含めない
- 候補の「有力」は ◎ = 2点、△ = 1点 の合計が最も高い候補（同点はすべて）
- 村の状態（日程決定など）は DB の関数経由でのみ変更できる。直接の更新は名前とメモだけ
