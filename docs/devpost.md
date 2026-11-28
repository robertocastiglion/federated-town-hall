# Federated Town Hall — Devpost submission text

Draft for the Devpost form. Paste each section into the matching field.

## Tagline

Each town publishes its own agent; anyone can ask one question and compare several
towns, with sources, tables and charts. No central database.

## Inspiration

Italy has almost 8,000 municipalities. Their rules (statutes, waste tax regulations,
council rules) and their accounts are public, but scattered across PDFs and national
portals. A journalist or a councillor who wants to compare three neighbouring towns
spends days reading. We wanted each town to answer for itself, and a comparison to be
one question away, without anyone building a central database that goes out of date.

## What it does

Two public sites:

- **Town sites** (https://town-hall-comuni.pages.dev): what each town would publish on
  its own website. Sarego, Lonigo and Brendola (Province of Vicenza) each have a page and
  an agent network that searches the town's official documents and its spending data,
  2016-2025, from the Ministry of Economy and Finance (OpenBDAP) with ISTAT population.
  The read-only actions are shared with every other agentic website.
- **Comparison site** (https://town-hall-confronto.pages.dev): holds no town data. Its
  assistant asks each town's own network, after the visitor agrees on a card, and
  answers with a table of sources and, for numbers, a chart.

Example: "How has current spending per inhabitant changed since 2020 in each town?"
The comparison assistant asks Brendola, Lonigo and Sarego one at a time. Each town
answers from its official accounts with exact figures, population, euro per inhabitant
and a computed trend; the comparison shows a table and a line chart: Lonigo +28.42%
(highest in 2025), Brendola +10.67% and Sarego +12.57% (both highest in 2023).

## How we built it

- The challenge's agentify skill and browser runtime: each site publishes
  `agent-manifest.json` and its network in JSON with open CORS; the network runs in the
  visitor's browser.
- A kit (`tools/townhall-kit/`) turns a town's public documents into a conforming site:
  it splits statutes and regulations into articles, prebuilds a search index, extracts
  the town's spending from the OpenBDAP closing accounts, writes the page, the actions,
  the network, the manifest and the tests, then validates everything with the skill's
  build. Adding a town is one JSON file.
- Read-only actions shared through the action bridge with `callerOrigins: ["*"]`:
  `search_documents` and `get_budget`. Figures are exact and come with the source file of
  each year; trends (change, highest and lowest year) are computed in code, so the model
  only copies numbers.
- A publisher-funded LLM proxy (Cloudflare Worker, DeepSeek) so visitors chat without a
  key, with daily limits; visitors can bring their own key.

## Challenges we ran into

- A caller gives each partner bridge 10 seconds to start, in a hidden frame. Towns on one
  host share a thread, and cold bridges on the public host took 6.5-9 seconds. We
  prebuilt the search index, load data on first use, ask one town at a time, and gave
  hidden frames 30 seconds.
- Several towns on one host merged into one card in the runtime's agents panel. We fixed
  it in our copy and reported it upstream (cognizant-ai-labs/agentic-web#112).
- Numbers: language models round and invent. Every figure comes from a tool result; the
  tool computes per-inhabitant values and trends; the instructions forbid computing.
  We checked the extracted totals against OpenBDAP's own mission summary for every town
  and year: zero differences.

## Accomplishments that we're proud of

- A comparison across three towns' agents with tables and charts, where every number
  matches the official accounts.
- A town's folder can be copied as is to the town's own website.

## What we learned

Federation works when each agent is small, read-only and precise, and the caller does
the comparing. Data must be prepared at build time: a partner agent has seconds, not
minutes, to start.

## What's next for Federated Town Hall

More towns of the province, budgets (previsione) next to closing accounts, and a
conformity checker for town sites built by others.

## Built with

agentify-website skill and runtime, JavaScript, Node.js, MiniSearch, Cloudflare Pages,
Cloudflare Workers and Durable Objects, DeepSeek, OpenBDAP (MEF), ISTAT open data.

## Links

- Comparison: https://town-hall-confronto.pages.dev
- Towns: https://town-hall-comuni.pages.dev
- Code: https://github.com/robertocastiglion/federated-town-hall (Apache-2.0)
