---

## 作業結果
- `.cursor/commands/commit.md` を新規作成した
- Cursorエディタで `/commit` として呼び出せるカスタムコマンドを実装
- コマンドの動作フロー: `git diff --staged` で差分確認 → ステージ済み変更なしの場合はユーザー通知して終了 → 規則に従ったコミットメッセージ生成 → `git commit -m` 実行
- ルートの `commit.md` のコミットメッセージ規則（8つのconventional commit types、100文字制限、single-line制約、imperative mood）を全てコマンドファイルに直接組み込み済み

## 変更内容
| 種別 | ファイル | 内容 |
|------|---------|------|
| 作成 | `.cursor/commands/commit.md` | Cursorカスタムコマンド（コミット実行用プロンプト、56行） |

## ビルド結果
- 該当なし（プレーンMarkdownファイルのみの成果物のため、ビルド対象のコードは存在しない）

## テスト結果
- 該当なし（実行可能なコード（クラス・関数）を含まないため、単体テストの対象がない。詳細は `coder-decisions.md` の決定ログ #2 に記載）