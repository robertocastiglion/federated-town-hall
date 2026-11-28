Title: Agents panel merges partner networks that share one host

## What happens

The "Agents working for you" panel in `skills/agentify-website/runtime/ui.js` keeps one
card per partner host. When a page calls several partner networks published on the same
host, in different folders, their cards merge into one.

Example: a comparison site calls three town networks on one host:

- `https://town-hall-comuni.pages.dev/sarego/sarego_town_hall`
- `https://town-hall-comuni.pages.dev/lonigo/lonigo_town_hall`
- `https://town-hall-comuni.pages.dev/brendola/brendola_town_hall`

The panel shows one partner card. Its address is the first network's, and its name
changes to whichever network was called last. The visitor sees, for example, "Comune di
Sarego" with the address of Brendola's network. The same merge applies to the card's
status dot and to the inspector, which shows the first session found on that host.

## Cause

`nodeMeta` and `nodeStatus` use the host as key:

```js
if (!nodeMeta.has(u.host)) nodeMeta.set(u.host, { label, role: "partner network", ... });
```

`ensureRemoteNode`, `setActive`, `labelOf` and `openInspector` use the same key, so a
second network on the host updates the first one's card.

## Suggested fix

Key partner cards by host and network name (the last path segment, which the trace
events already carry as `network`, or in `url` for `remote_fetch`):

- key = `${host}/${network}` for remote networks; the page's own card stays on its host;
- `ensureRemoteNode(host, { network, url })` derives the key and stores `host`,
  `network` and `key` in the card's metadata;
- `remote_fetch` and `remote_call` activate the card by that key;
- events with only a host (`model_call`, `mcp_call`) use the host's latest network key;
- `openInspector` matches the session by host and network name, and filters the
  activity by `ev.network` when present.

We applied this fix in our copy (about 45 changed lines in `ui.js`) and tested it with
three partner networks on one host: one card each, the right card active during each
call, names and addresses consistent. Happy to open a pull request if useful.

## Version

`skills/agentify-website/runtime/ui.js` at commit `2e539e9` (2026-11-25).
