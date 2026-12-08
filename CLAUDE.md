# CLAUDE.md

このファイルは、このリポジトリで作業する Claude Code 向けのガイドです。

@AGENTS.md

## プロジェクト概要

- 名称: CAMP GUILD（キャンプギルド）／ リポジトリ名 camp-app
- 概要: 友達同士でキャンプの企画・日程調整・準備・思い出の記録をまとめて行う Web アプリ。ギルド＝友達グループ、クエスト＝ギルドの掲示板に貼るキャンプの募集（行きたい人が「受注」して参加）、村＝アプリの拠点（ホーム画面）
- 設計書: [docs/DESIGN.md](docs/DESIGN.md)（画面、DB、RLS、ロードマップ、決定済みの仕様）。仕様を判断するときは必ずここを参照し、重要な仕様は勝手に決めずにユーザーに確認する
- 技術スタック: Next.js 16（App Router, Turbopack, cacheComponents 有効）/ React 19 / TypeScript / Tailwind CSS v4 / shadcn/ui（radix-nova）/ Supabase（Auth・PostgreSQL・Storage）/ Vercel

## 開発コマンド

```bash
npm install          # 依存関係のインストール
npm run dev          # 開発サーバー（http://localhost:3000）
npm run lint         # ESLint
npm run typecheck    # ルートの型を生成してから tsc --noEmit
npm run build        # 本番ビルド
npx shadcn@latest add <component>   # UI 部品の追加（src/components/ui に生成される）
npm run db:push      # supabase/migrations をクラウドの DB に適用（要 supabase login / link）
npm run db:types     # DB から型を生成して src/types/database.ts を上書き
```

変更後は `npm run lint`、`npm run typecheck`、`npm run build` が通ることを確認してからコミットする。

## ディレクトリ構成

```
src/app/            ページ（App Router）。構成案は docs/DESIGN.md 2.3
src/components/ui/  shadcn/ui の部品（必要に応じて調整してよい）
src/lib/supabase/   Supabase クライアント（server.ts / client.ts / proxy.ts / env.ts）
src/proxy.ts        Next.js 16 の Proxy（旧 middleware）。Supabase のセッションを更新する
src/lib/auth.ts     getCurrentUser()：ログインユーザーの取得（未ログインなら /login へ）。Server Action の最初で必ず呼ぶ
src/lib/data/       DB の読み取り関数（機能ごと）
src/lib/validators.ts zod スキーマとフォームの状態型
src/types/database.ts DB の型（npm run db:types で生成）
supabase/migrations/ DB スキーマと RLS の SQL。DB の変更は必ず新しいマイグレーションファイルで行う
docs/               設計書
```

## 実装上の注意

- Next.js 16 は学習データと異なる点が多い。実装前に `node_modules/next/dist/docs/` の該当ガイドを読むこと
  - `middleware.ts` ではなく `proxy.ts`（関数名も `proxy`）
  - cacheComponents が有効：`cookies()` を読む処理（Supabase のサーバークライアントを含む）は `<Suspense>` の内側か `loading.tsx` があるセグメントに置く
- 認可は Supabase の RLS で行う。クライアントの条件分岐だけに頼らない。招待コードでの参加は DB の関数（RPC）経由にする
- Supabase の環境変数は `.env.local`（`.env.example` 参照）。publishable key 以外の秘密の鍵はクライアントのコードに書かない
- Docker がないため、Supabase はクラウドのプロジェクトを使う
- デザイン：ブランドカラーは `globals.css` のトークン（`forest` / `forest-soft` / `sand` / `paper` / `ember` / `ink`）を使う。見出しの明朝体は `font-heading`。スマホ幅（375px）を最優先する
- UI の文言は日本語。「ギルド」「クエスト」「受注」「村」などのゲームの用語は名前としてだけ使い、操作の説明は普通の言葉で書く

## Git 運用ルール

### 基本方針: 変更のたびに GitHub へプッシュする

コードを変更したら、作業の区切りごとに必ずコミットし、GitHub のリモートリポジトリへプッシュすること。ローカルだけに変更を溜め込まない。

### 手順

1. 変更内容を確認する: `git status` / `git diff`
2. 関連するファイルだけをステージする: `git add <ファイル>`（`git add -A` で不要なファイルを巻き込まないよう注意）
3. コミットする: `git commit -m "<メッセージ>"`
4. プッシュする: `git push`（初回は `git push -u origin <ブランチ名>`）
5. プッシュが成功したことを確認してから作業完了とする。失敗した場合は原因を報告し、勝手に強制プッシュしない。

### コミットメッセージ

- 日本語で、何を・なぜ変更したかを簡潔に書く
- 1 コミット = 1 つの論理的な変更を目安にする
- 例: `キャンプ場一覧画面に検索フィルタを追加`

### 禁止事項・注意点

- `git push --force` や `git reset --hard` などの破壊的操作は、ユーザーの明示的な指示がない限り行わない
- `--no-verify` でフックをスキップしない
- 秘密情報（`.env`、API キー、認証情報ファイルなど）をコミットしない。`.gitignore` で除外する
- テストやビルドが失敗している状態のコードはプッシュしない（実行可能な場合は事前に確認する）

## コーディング規約

- TypeScript の `any` は使わない。DB の型は Supabase から生成した型を使う
- データ取得は Server Component、更新は Server Actions を基本にする。Client Component は操作が必要な部分だけにする
- 部品は `src/components/<機能名>/` に機能ごとにまとめる
- フォームの入力チェックは zod のスキーマで行い、クライアントとサーバーで共有する
