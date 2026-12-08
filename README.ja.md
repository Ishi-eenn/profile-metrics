# profile-metrics

[English](README.md) | **日本語**

`metrics` ライクな GitHub プロフィール用 SVG ジェネレーターを、プラグイン単位で
組み立てるミニマル実装です。

各プラグインは自身でデータを取得し、1 つのセクションを返します。ランナーが
プラグインごとに失敗を隔離するため、1 つのプラグインが壊れてもカード全体が
壊れることはありません。出力は単一の自己完結した SVG（フォントはシステム
フォントスタック、画像は base64 でインライン埋め込み）なので、GitHub の
`<img>` タグ内でも正しく表示されます。

## 構成

```
src/
  index.ts          オーケストレーション（取得 → 描画 → 書き出し・エラー隔離）
  types.ts          Plugin / Section / context の型（契約）
  github.ts         GraphQL + REST クライアント（グローバル fetch）
  svg.ts            エスケープ + 画像の base64 インライン化
  render/
    card.ts         各セクションを 1 枚の SVG カードに積み上げ
    terminal.ts     ray.so 風ターミナルウィンドウ（feature 非依存）
  features/         機能ごとに 1 フォルダで部品を co-locate:
    header/         fetch.ts · icons.ts · card.ts · terminal.ts
    activity/       fetch.ts · icons.ts · card.ts · terminal.ts
    repositories/   fetch.ts · icons.ts · card.ts · terminal.ts
    languages/      fetch.ts · card.ts · terminal.ts
```

各 feature フォルダは `index.ts` から、カードの `Plugin`（`card.ts`）、データ
取得（`fetch.ts`）、必要ならターミナルブロック（`terminal.ts`）を公開します。

出力画像は 2 枚です: `metrics.svg`（カード）と `terminal.svg`（languages +
activity を ray.so 風のターミナルウィンドウで描画）。どちらも出力ブランチに
publish されます:

```md
<img src="https://raw.githubusercontent.com/Ishi-eenn/profile-metrics/metrics-output/terminal.svg" width="480" />
```

## カードのレイアウト

カードは `METRICS_ORDER` で決まります。`,` はセクションの順序（名前を**外せば
非表示**）、`|` はカードを横並びのカラムに分割します:

```bash
METRICS_ORDER="header,activity,repositories,languages" npm start  # 単一カラム
METRICS_ORDER="header,activity | repositories,languages" npm start  # 2 カラム
METRICS_ORDER=header,activity npm start                           # 残りを非表示
```

Activity の各行も `METRICS_ACTIVITY`（`commits,reviews,prs,issues,comments` の
任意の部分集合・順序）で制御できます:

```bash
METRICS_ACTIVITY=commits,prs,comments npm start     # この3行だけ表示
```


Languages はソースのバイト数で加重されます。`METRICS_LANGUAGES=commits` を指定すると
コミット数での加重に切り替わり、各コミットをそのリポジトリの主言語に割り当てます。
大きなリポジトリ 1 つに全体が支配されないぶん、実際に手を動かした割合に近くなります:

```bash
METRICS_LANGUAGES=commits npm start
```

ターミナル画像は `METRICS_TERMINAL` で制御します。`,` はブロックの順序
（`profile,activity,repositories,languages`）、`|` はウィンドウを横並びの
ペインに分割（tmux 風）します:

```bash
METRICS_TERMINAL=languages npm start                                    # languages のみ
METRICS_TERMINAL="profile,activity | repositories,languages" npm start  # 2 ペイン
METRICS_TERMINAL="languages | profile" npm start                        # 左右の順序
```

デフォルトは `METRICS_ORDER=header,activity | repositories,languages`、
`METRICS_ACTIVITY=commits,reviews,prs,issues,comments`、
`METRICS_TERMINAL=profile,activity | repositories,languages`、
`METRICS_LANGUAGES=bytes`。自動実行ではワークフローの
`Generate` ステップの `env:` で設定します。

## 自分のプロフィールで使う

fork は不要です。プロフィール用リポジトリ（`<ユーザー名>/<ユーザー名>`）に次の
ワークフローを置くだけで、毎日画像が生成され、そのリポジトリの
`metrics-output` ブランチに publish されます。

```yaml
# .github/workflows/metrics.yml
name: Metrics
on:
  schedule: [{ cron: "0 0 * * *" }]  # 毎日更新
  workflow_dispatch:                  # 手動実行用

permissions:
  contents: write

jobs:
  metrics:
    runs-on: ubuntu-latest
    steps:
      # profile-metrics のコードを取得
      - uses: actions/checkout@v4
        with:
          repository: Ishi-eenn/profile-metrics

      - uses: actions/setup-node@v4
        with:
          node-version: 20

      - run: npm ci

      - run: npm start
        env:
          GITHUB_TOKEN: ${{ secrets.METRICS_TOKEN || secrets.GITHUB_TOKEN }}
          METRICS_USER: ${{ github.repository_owner }}
          # 表示内容は下の「カードのレイアウト」の環境変数で変更できます
          METRICS_TERMINAL: profile,activity | repositories,languages

      - run: |
          mkdir -p public
          cp metrics.svg terminal.svg public/

      # 自分のリポジトリの metrics-output ブランチに publish
      - uses: JamesIves/github-pages-deploy-action@v4
        with:
          branch: metrics-output
          folder: public
          single-commit: true
```

ワークフローを置いたら、Actions タブから「Metrics」を手動実行（Run workflow）
します。生成後、プロフィールの README から次のように参照します:

```md
<img src="https://raw.githubusercontent.com/<ユーザー名>/<ユーザー名>/metrics-output/terminal.svg" width="480" />
```

プライベート貢献も数えたい場合は、下の「プライベート貢献（任意）」を参照してください。

## ローカル実行

```bash
npm install
GITHUB_TOKEN=$(gh auth token) METRICS_USER=<あなたのログイン名> npm start
# -> metrics.svg を書き出します
```

## 自動化（GitHub Actions）

`.github/workflows/metrics.yml` が毎日実行され、`metrics.svg` を再生成して
専用の `metrics-output` ブランチへ publish します（`single-commit` なので
このブランチに履歴が積もらず、`main` はコードだけのまま保たれます）。
プロフィールの README からは次のように参照します:

```md
<img src="https://raw.githubusercontent.com/Ishi-eenn/profile-metrics/metrics-output/metrics.svg" width="100%" />
```

プルリクエストでは SVG の生成と artifact へのアップロードのみを行い、publish は
しません。そのため `main` にブランチ保護をかけたまま運用できます。

### プライベート貢献（任意）

デフォルトではビルトインの `GITHUB_TOKEN` を使うため、**公開データのみ**が対象です
（commit / review / issue のカウントは公開分だけ）。プライベート貢献も数えたい
（metrics 相当の総数に合わせたい）場合は、`METRICS_TOKEN` という名前の
リポジトリシークレットに Personal Access Token を登録してください。存在すれば
ワークフローが自動的にそちらを使います。

## 機能を追加する

1. `src/features/<name>/` を作成し、`card.ts`（`Plugin` を export）と、必要に
   応じて `fetch.ts` / `terminal.ts` / `icons.ts`、そしてそれらを re-export する
   `index.ts` を置きます。
2. `src/index.ts` の `registry` に登録します（ターミナルブロックがある場合は
   `METRICS_TERMINAL` の処理にも組み込みます）。

## ライセンス

[MIT](LICENSE)
