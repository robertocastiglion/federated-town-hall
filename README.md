# Federated Town Hall

Open agentic websites for Italian municipalities. Each town publishes its official
documents together with an agent network that any browser can run and any other
agentic website can call. A journalist, a councillor or a province can then ask one
question and compare several towns, without a central database, a registry or a
server-side agent runtime: each town keeps and updates its own documents.

Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/), on
the [Worldwide Agentic Web MVP spec](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md)
(profile 0.3).

## Two sites

| Site | Role | Public URL |
| --- | --- | --- |
| `sites/comuni/` | What each town would host on its own website: one folder per town, each an agent site with its network `<town>_town_hall` | https://town-hall-comuni.pages.dev |
| `sites/confronto/` | A separate comparison site that holds no town data: its assistant asks each town's network, after the visitor agrees on a card, and answers with a table of sources | https://town-hall-confronto.pages.dev |

Network URLs: `https://town-hall-comuni.pages.dev/<town>/<town>_town_hall`
(`sarego`, `lonigo`, `brendola`) and `https://town-hall-confronto.pages.dev/town_comparison`.

Example: "In which town do citizens need fewer signatures to call a referendum?" The
comparison assistant asks Sarego, Lonigo and Brendola one at a time and answers: Sarego
20% of electors (statute, art. 15), Lonigo 1,000 signatures (art. 18), Brendola 15%
(art. 49).

## What is here

| Path | What it is |
| --- | --- |
| `tools/townhall-kit/` | The kit: turns a town's public documents into a conforming agent site |
| `sources/` | Plain text of the public documents (statutes from the Ministry of the Interior archive, town regulations) |
| `proxy/` | Publisher-funded LLM router (Cloudflare Worker): visitors chat without a key |
| `tools/agentify-website/` | The challenge's agentify skill and browser runtime (Apache-2.0); one edit in `runtime/ui.js`, see its README |

## Build and run

Needs Node.js 22 or newer.

```shell
node tools/townhall-kit/build.mjs --local
node tools/townhall-kit/serve.mjs sites/comuni --port 8081
node tools/townhall-kit/serve.mjs sites/confronto --port 8082
cd proxy && npm install && npm run dev
```

Open http://localhost:8082 for the comparison and http://127.0.0.1:8081 for the towns.
The two sites must be on different host names, as in production. The proxy needs a
DeepSeek key in `proxy/.dev.vars` (`DEEPSEEK_API_KEY=...`, git-ignored).

`build.mjs` without `--local` writes the public URLs. `serve.mjs` applies the folder's
`_headers` file the way Cloudflare Pages does, so CORS works in subfolders too.

Tests: `node --test "sites/comuni/<town>/tests/*.test.mjs"`.

## Add a town

1. Get its public documents as plain text, for example its statute from
   `dait.interno.gov.it/documenti/statuti/`, with `pdftotext -layout`.
2. Write `tools/townhall-kit/comuni/<town>.json` (copy `lonigo.json`): names, documents
   with title and source link, topics, sample questions, one test search.
3. Optional, spending data: add `"budget": { "istat_code": "<province><town>" }` to the
   config (for example `"024098"` for Sarego), put the OpenBDAP and ISTAT files in
   `sources/raw/bdap/` (see below) and run `node tools/townhall-kit/budget.mjs`.
4. Run `node tools/townhall-kit/build.mjs`. The comparison site picks the town up.

The kit splits each document into articles (`chunk.mjs`), builds the search index once
(`data/index.json`), and writes the page, the read-only actions shared with every agent
site, the network, the manifest, the CORS `_headers` and the tests, then validates
everything with the skill's build. Generated sites must not be edited by hand.

A town's folder can be copied as is to the town's own website: the network URL is then
that folder plus `<town>_town_hall`.

## Design notes

- **Read-only.** Towns share only `get_site_state`, `search_documents` and
  `get_budget`, with `callerOrigins: ["*"]`: documents and accounts are public.
- **Exact figures.** `get_budget` returns spending by year, mission and programme
  (commitments and payments in euro, population, euro per inhabitant) with the source
  file of each year. The assistants are told to copy figures, never to compute them; the
  comparison site turns the towns' figures into a table and a chart.
- **Light bridges.** A caller runs each partner action in a hidden frame on the
  partner's origin and gives it 10 seconds to start. Towns on one origin share a thread,
  so the index is prebuilt, data load on first search, and the comparison assistant
  asks one town at a time.
- **Inference.** Both sites use the publisher-funded proxy. Partner networks run on the
  caller's router, so the comparison site pays for the towns' model calls too.

### The proxy

`proxy/src/index.js` accepts `POST /v1/chat/completions` in the OpenAI format with no
`Authorization` header, as the runtime sends it for a `publisher_funded` router. It
answers CORS only for `ALLOWED_ORIGINS`, forces the model (`deepseek-chat`) and
`max_tokens`, refuses bodies over 200 KB, counts calls per day and per IP in a Durable
Object (then 429 with a plain-text message), and streams DeepSeek's reply back. The hard
spending cap is the prepaid DeepSeek balance.

## Data

Only public documents and open data. This project is independent and is not any
municipality's official website. Answers summarise public documents and are not legal
advice.

Spending: closing accounts (rendiconto) 2016-2025 from
[OpenBDAP](https://openbdap.rgs.mef.gov.it/it/FET/Analizza) (Ministry of Economy and
Finance, RGS), file "Rendiconto - Schemi di bilancio" for Veneto, table "Spese"
(commitments, `Impegni`, and payments by mission, programme and title). Population:
ISTAT residents on 1 January (POSAS, 2019-2025; earlier years have no per-inhabitant
values). `tools/townhall-kit/budget.mjs` reads the downloaded zip files
(`sources/raw/bdap/bdap_rendiconto_<year>_veneto.zip`, `istat_posas_<year>.zip`, not in
git) and writes `sources/budget/<town>.json`. The per-mission sums match OpenBDAP's own
"Spese Riepilogo Missioni" table for every town and year.

## Licence

Apache-2.0. `tools/agentify-website/` and each site's `runtime/` come from
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web)
(Apache-2.0). `vendor/minisearch.js` is MiniSearch 7.2.0 (MIT).
