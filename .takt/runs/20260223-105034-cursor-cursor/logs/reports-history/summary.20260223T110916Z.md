# タスク完了サマリー

## タスク
Cursorエディタのコミット用カスタムコマンドファイル（`/commit`）を作成する。既存のルート `commit.md` のコミットメッセージ規則に従い、ステージ済み変更の差分確認→メッセージ生成→コミット実行を行うコマンドを `.cursor/commands/commit.md` に新規作成した。

## 結果
完了

## 変更内容
| 種別 | ファイル | 概要 |
|------|---------|------|
| 作成 | `.cursor/commands/commit.md` | Cursor カスタムコマンド。ステージ済み変更の確認、conventional commits 規則（`<type>: <description>`、1行、100文字以内）に基づくメッセージ生成、`git commit` 実行を指示するプロンプト |

## 確認コマンド
```bash
# ビルド確認
pnpm run build

# ファイル確認
cat .cursor/commands/commit.md
```
