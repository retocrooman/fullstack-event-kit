# タスク計画

## 元の要求

`commit.md` を Cursor コマンドとして使えるように `.cursor/commands/commit.md` に移動する。

## 分析結果

### 目的

プロジェクトルートにある `commit.md` を `.cursor/commands/commit.md` に移動し、Cursor のコマンドとして利用可能にする。

### スコープ

| 対象 | パス | 操作 |
|------|------|------|
| 移動元 | `commit.md`（プロジェクトルート、47行） | 削除（移動により） |
| 移動先 | `.cursor/commands/commit.md` | 新規作成（移動により） |
| 対象外 | `.claude/comments/commit.md`（44行、別用途） | 変更なし |

`.cursor/commands/` ディレクトリは現在存在しないため、作成が必要。

### 実装アプローチ

設計判断不要の小規模タスク（ファイル1つの移動）。

1. `.cursor/commands/` ディレクトリを作成する（`mkdir -p`）
2. `commit.md` を `.cursor/commands/commit.md` に移動する（`mv`）
   - `mv` により元ファイルは自動的に削除される
   - ファイル内容は一切変更しない

### 完了条件

- `.cursor/commands/commit.md` が存在し、内容が元の `commit.md` と同一であること
- プロジェクトルートに `commit.md` が存在しないこと
- `.claude/comments/commit.md` が変更されていないこと