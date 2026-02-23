# タスク完了サマリー

## タスク
`commit.md` を Cursor コマンドとして使えるように `.cursor/commands/commit.md` に移動する。

## 結果
完了

## 変更内容
| 種別 | ファイル | 概要 |
|------|---------|------|
| 作成 | `.cursor/commands/commit.md` | プロジェクトルートから移動（内容変更なし） |
| 削除 | `commit.md` | 移動元ファイルの削除 |

## 確認コマンド
```bash
ls -la .cursor/commands/commit.md
ls commit.md  # No such file or directory であること
```