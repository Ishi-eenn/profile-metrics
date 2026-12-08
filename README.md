# profile-metrics

**English** | [日本語](README.ja.md)

A minimal, `metrics`-style GitHub profile SVG generator built plugin-by-plugin.

Each plugin fetches its own data and returns one section; the runner isolates
failures so a single broken plugin never breaks the whole card. The output is a
single self-contained SVG (fonts via system stack, images inlined as base64) so
it renders correctly inside a GitHub `<img>` tag.

## Structure

```
src/
  index.ts          orchestration (fetch → render → write, error isolation)
  types.ts          Plugin / Section / context contracts
  github.ts         GraphQL + REST clients (global fetch)
  svg.ts            escaping + base64 image inlining
  render/
    card.ts         stacks sections into one SVG card
    terminal.ts     ray.so-style terminal window (feature-agnostic)
  features/         one folder per feature, co-locating its pieces:
    header/         fetch.ts · icons.ts · card.ts · terminal.ts
    activity/       fetch.ts · icons.ts · card.ts · terminal.ts
    repositories/   fetch.ts · icons.ts · card.ts · terminal.ts
    languages/      fetch.ts · card.ts · terminal.ts
```

Each feature folder exposes (via its `index.ts`): a card `Plugin` (`card.ts`), a
data fetcher (`fetch.ts`), and optionally a terminal block (`terminal.ts`).

Two images are produced: `metrics.svg` (the card) and `terminal.svg` (a
ray.so-style terminal window rendering languages + activity). Both are published
to the output branch:

```md
<img src="https://raw.githubusercontent.com/Ishi-eenn/profile-metrics/metrics-output/terminal.svg" width="480" />
```

## Card layout

The card is laid out by `METRICS_ORDER`: `,` orders sections (omit a name to
**hide** it), and `|` splits the card into side-by-side columns:

```bash
METRICS_ORDER="header,activity,repositories,languages" npm start  # single column
METRICS_ORDER="header,activity | repositories,languages" npm start  # two columns
METRICS_ORDER=header,activity npm start                           # hide the rest
```

Activity rows are likewise controlled by `METRICS_ACTIVITY` (any subset/order of
`commits,reviews,prs,issues,comments`):

```bash
METRICS_ACTIVITY=commits,prs,comments npm start     # only these three rows
```


The languages block is weighted by source bytes. `METRICS_LANGUAGES=commits`
weights it by commits instead, attributing each commit to its repository's
primary language — closer to where the work went, since a single large
repository no longer dominates the share:

```bash
METRICS_LANGUAGES=commits npm start
```

The terminal image is controlled by `METRICS_TERMINAL`: `,` orders blocks
(`profile,activity,repositories,languages`), and `|` splits the window into
side-by-side panes (tmux-style):

```bash
METRICS_TERMINAL=languages npm start                                    # languages only
METRICS_TERMINAL="profile,activity | repositories,languages" npm start  # two panes
METRICS_TERMINAL="languages | profile" npm start                        # right/left order
```

Defaults: `METRICS_ORDER=header,activity | repositories,languages`,
`METRICS_ACTIVITY=commits,reviews,prs,issues,comments`,
`METRICS_TERMINAL=profile,activity | repositories,languages`,
`METRICS_LANGUAGES=bytes`. Set them in the
workflow's `Generate` step `env:` for automated runs.

## Use it on your own profile

No fork needed. Add the workflow below to your profile repository
(`<user>/<user>`); it regenerates the images daily and publishes them to that
repository's `metrics-output` branch.

```yaml
# .github/workflows/metrics.yml
name: Metrics
on:
  schedule: [{ cron: "0 0 * * *" }]  # daily
  workflow_dispatch:                  # manual run

permissions:
  contents: write

jobs:
  metrics:
    runs-on: ubuntu-latest
    steps:
      # Fetch the profile-metrics code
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
          # Customize the output with the env vars under "Card layout" below
          METRICS_TERMINAL: profile,activity | repositories,languages

      - run: |
          mkdir -p public
          cp metrics.svg terminal.svg public/

      # Publish to the metrics-output branch of your repository
      - uses: JamesIves/github-pages-deploy-action@v4
        with:
          branch: metrics-output
          folder: public
          single-commit: true
```

Then run "Metrics" once from the Actions tab (Run workflow) and reference the
image from your profile README:

```md
<img src="https://raw.githubusercontent.com/<user>/<user>/metrics-output/terminal.svg" width="480" />
```

To count private contributions too, see "Private contributions (optional)" below.

## Run locally

```bash
npm install
GITHUB_TOKEN=$(gh auth token) METRICS_USER=<your-login> npm start
# -> writes metrics.svg
```

## Automate (GitHub Actions)

`.github/workflows/metrics.yml` runs daily, regenerates `metrics.svg`, and
publishes it to the dedicated `metrics-output` branch (`single-commit`, so that
branch never accumulates history and `main` stays code-only). Reference it from
your profile README:

```md
<img src="https://raw.githubusercontent.com/Ishi-eenn/profile-metrics/metrics-output/metrics.svg" width="100%" />
```

On pull requests the workflow only generates the SVG and uploads it as an
artifact — it does not publish, so `main` can be fully branch-protected.

### Private contributions (optional)

By default the workflow uses the built-in `GITHUB_TOKEN`, which only sees
**public** data — so the commit / review / issue counts reflect public activity
only. To count private contributions too (and match a metrics-style total), add
a Personal Access Token as a repository secret named `METRICS_TOKEN`; the
workflow uses it automatically when present.

## Add a feature

1. Create `src/features/<name>/` with `card.ts` (exporting a `Plugin`) and,
   as needed, `fetch.ts` / `terminal.ts` / `icons.ts`, plus an `index.ts`
   re-exporting them.
2. Register the plugin in `registry` in `src/index.ts` (and, if it has a
   terminal block, wire it into the `METRICS_TERMINAL` handling there).

## License

[MIT](LICENSE)
