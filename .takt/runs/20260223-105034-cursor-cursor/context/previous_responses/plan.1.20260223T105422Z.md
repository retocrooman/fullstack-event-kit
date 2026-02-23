計画をレポートファイルに出力しました。

## 計画サマリー

### タスク
Cursorエディタのカスタムコマンド `/commit` を新規作成する。

### 調査結果
- **既存の `commit.md`** はプロジェクトルートに配置されたコミットメッセージ規則のドキュメント（Cursorカスタムコマンドではない）
- **`.cursor/` ディレクトリ** はプロジェクトに存在しない
- Cursorカスタムコマンドは `.cursor/commands/*.md` に配置する仕様（Cursor 1.6+）

### 変更内容
| ファイル | 操作 |
|---------|------|
| `.cursor/commands/commit.md` | 新規作成 |

### 実装アプローチ
- `.cursor/commands/commit.md` にプレーンMarkdown形式のプロンプトを作成
- `commit.md` のルール（single-line、conventional commits、100文字以内）をコマンド内に直接組み込む
- コマンド実行フロー: `git diff --staged` で差分確認 → メッセージ生成 → `git commit -m` 実行
- ステージ済み変更がない場合の処理も含める