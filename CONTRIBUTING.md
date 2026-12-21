# Contributing to Game of Countries

## How development and contributions work

I try out ideas in a private repository and publish reviewed versions of
Free play here. That keeps the public history easy to follow. I also keep
the schedule of upcoming Daily puzzles private so players can’t see the
answers in advance.

You can contribute entirely through this public repository.

1. **Suggest a change.** Open an issue to report a bug, flag a data error or
   discuss an idea. Leave out personal details. For a data correction,
   include a link to the source.
2. **Submit a change.** When your change is ready for review, open a pull
   request against `main` here. Branches and pull requests are public immediately.
3. **Follow the review.** GitHub Actions runs automated checks on pull requests.
   I review the changes and discuss any revisions with you on the pull request.

I include accepted changes in public Free play releases and carry relevant
changes over to the hosted game. Publishing a release here does not
automatically update [gameofcountries.org](https://gameofcountries.org/).

## Preparing a pull request

Use a small branch and describe what changed, how to check it, and which
browsers you tested. For changes to gameplay or Statistics, test all three challenges
with keyboard and touch, reload an unfinished round, and try a disposable save.
Never attach a player's real save, feedback, credentials or logs containing
personal information. Keep deployment settings and Daily inputs out of changes.

## Check the website

Run these commands from `web/` with Node.js 24.

```sh
npm ci
npm test
npm run build
npx playwright install chromium
npm run check:ui
```

The browser check uses local build files at phone and desktop sizes and rejects
API requests. Generated files in `web/public/data` and `web/dist` stay untracked.
The production build keeps the original JSON files and adds copies under
`data/cache/` with a content hash in each path. Keep the preload and the game
on the same URL. Only the hashed copies use the one-year immutable cache policy.

After updating `flag-icons`, the country list or [trade partner flags](web/src/assets/partnerFlags.json), run
`node scripts/build-flag-sprite.mjs` from `web/`. Check each changed flag against
the previous sprite, verify the country codes in `src/assets/flags.json` and
update `public/THIRD_PARTY_NOTICES.txt` to match the installed version.

Hosts can use [the preview image](web/public/og-image.png) with their own
absolute image URL. Run `node scripts/build-og-image.mjs` from `web/` after
editing its HTML template.

## Check the pipeline

From the repository root use Python 3.12 and a virtual environment.

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install --require-hashes -r requirements-dev.txt
ruff check pipeline tests
ruff format --check pipeline tests
python -m pytest -q
```

To update the lock, use Python 3.12 and run
`uv pip compile pyproject.toml --extra dev --generate-hashes -o requirements-dev.txt`.
Review dependency and hash changes together.

Tests use fixtures. A full `python -m pipeline build --year 2024` downloads large
datasets and may need manually supplied inputs. Run it only on a trusted checkout
after checking the provider terms. Source downloads go to `data/raw/` by default.
The pipeline writes working files to `build/out/` and reports to `build/reports/`.
These directories are ignored. Raw results may include material that cannot be
redistributed. The reviewed public snapshot is a separate selection.

For a proposed data change, document the provider, original URL, release, rights,
credit, reference year, units, transformations and missing values. Check country
matches, totals, labels and the rendered profile. Review fields individually
against the [data notice](docs/DATA-NOTICE.md). Keep missing breakdowns unknown.
Do not replace the snapshot wholesale with a local build.

By contributing, you agree to license your original contributions under
the [MIT licence](LICENSE). This includes code, guides, educational text
and your own contributions to the dataset. Identify third-party material
separately and include its terms, required credits and evidence of permission
to redistribute it.
