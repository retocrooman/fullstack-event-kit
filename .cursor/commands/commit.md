# Commit

ステージ済みの変更に対して、コミットメッセージ規則に従ったコミットを実行する。

## 手順

### 1. ステージ済みの変更を確認する

`git diff --staged` を実行する。

出力が空の場合、ステージ済みの変更がない。以下のメッセージをユーザーに表示して**終了**する。コミットは実行しない。

> ステージ済みの変更がありません。`git add` でファイルをステージしてから再度実行してください。

### 2. コミットメッセージを生成する

`git diff --staged` の出力を分析し、以下の規則に厳密に従ってコミットメッセージを生成する。

#### コミットメッセージ規則

- **フォーマット**: `<type>: <description>`
- **1行のみ** — body テキストは禁止
- **100文字以内**
- **命令形（imperative mood）を使用**（例: "add" ○ / "added" ✕ / "adds" ✕）

#### type 一覧

| type | 用途 |
|------|------|
| `feat` | 新機能 |
| `fix` | バグ修正 |
| `refactor` | コードリファクタリング |
| `test` | テストの追加・更新 |
| `docs` | ドキュメント変更 |
| `chore` | メンテナンスタスク |
| `style` | コードスタイル変更（フォーマット等） |
| `perf` | パフォーマンス改善 |

#### 例

```
feat: add user authentication with JWT
fix: resolve memory leak in event store
refactor: simplify account aggregate logic
test: add unit tests for payment service
```

### 3. コミットを実行する

生成したメッセージを使い、以下のコマンドを実行する。

```
git commit -m "<生成したメッセージ>"
```

コミット成功後、実行したコミットメッセージをユーザーに表示する。
