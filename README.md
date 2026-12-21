# Game of Countries

[Play Game of Countries](https://gameofcountries.org/)

Game of Countries is a free, non-commercial educational game (early version): learn about the world’s countries by playing. Inspired by Tradle.  No ads, tracking, cookies or accounts. Made with the help of AI.

Can you identify a country from its goods exports or electricity mix? Make up to
six guesses by typing a name or selecting a country on the map, then explore the country's economy, population, geography and energy
use.

In **Compare**, pick between two countries, then see the figures, the explanation
and the sources. The game draws from 542 questions and tracks your accuracy and
win streak. All three challenges run in Free play using the 2024 edition.

## Run locally

Use Node.js 24 and npm. From the repository root run

```sh
cd web
npm ci
npm run dev
```

Open the local address printed by Vite. Choose a challenge, then reload to check
that your progress persists. Finish a chart round to see the country profile or
make a pick in Compare to reveal the answer. In **Statistics**, expand **Back up
or restore your statistics** to save or load a file. Loading replaces local
progress. Choose **Undo import** in the reopened dialog before closing or reloading
if you picked the wrong file.

The client uses local browser storage. No account, external API, database or
download of raw statistics is needed. The official Daily service and feedback
are disabled in this checkout. The default Worker serves the built files and
returns HTTP 503 for unconfigured API calls. Run `npm run dev:full` for the
local Worker at `http://127.0.0.1:8787`.

The source includes shared components for Daily results and feedback so you can
inspect how the hosted game handles them. The public build omits the answer
provider, database bindings and deployment configuration. Changes here do
not deploy the official website.

## Project layout

- [React client](web/src) and [Worker](web/worker) contain the game and server code.
- [Build scripts](web/scripts) prepare the clues, comparisons and profiles from the
  [reviewed snapshot](data/out/2024). The year is a reference year. Check each
  figure's source, year, unit and flags for exceptions.
- [Python pipeline](pipeline) processes source files separately. See the
  [contributor guide](CONTRIBUTING.md) for tests and data updates.

## Reuse and attribution

You can use, modify and share the software for free under the [MIT licence](LICENSE).

The project’s original educational text, guides and contributions to the dataset
are available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Credit Game of Countries, link to this repository and the licence, and identify
your changes.

Read the [data notice](docs/DATA-NOTICE.md) before reusing data. Third parties
retain their rights. For example, FAO restricts using its data to promote a
commercial enterprise, product or service. Keep the [software and asset
notices](web/public/THIRD_PARTY_NOTICES.txt) with redistributed copies.
Please identify independent versions clearly and avoid implying endorsement.
