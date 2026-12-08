# Studio handoff

The state of the Studio for the next person or agent who takes it over: what works, what is ready for an agent, what only a person can do, and where the product stands against its competitors. The live status of each piece of work is its GitHub issue (label `project:studio`); this page says how they fit together. Update it when you hand the project over.

_Last updated: 2026-12-08._

## What exists and works

- **The Site** ([`apps/site/`](../apps/site/)): a Cloudflare Worker on ChatGPT Sites serving the private pages (connection, library, groups, results, snapshots), the MCP server at `POST /mcp` with its widget cards (`DraftCard`, `ResultCard`, `SnapshotCard`), BFL FLUX 3.1 Image generation with layout bounding boxes, D1 records and R2 images, and per-user BFL keys encrypted with AES-GCM.
- **The plugin** ([`apps/plugin/`](../apps/plugin/)): the app-backed ChatGPT plugin and its `flux-person-compose-studio` skill, which drives a composition in two modes, Surprise me and Walk through.
- **Paid work fails safe** (#1539, #1542, #1540): only a BFL refusal (400, 401, 402, 403, 422, 429) is recorded as Rejected; any other status or a timeout is uncertain and keeps the draft's claim, so a retry never pays twice; a request that never left the Worker is Rejected with "Nothing was sent to BFL; submit again." A result the delivery host refuses after `RESULT_EXPIRY_AGE` (BFL's 10 minutes plus a margin) is recorded as expired and releases the draft; that write never replaces a stored Ready result, and a failed generation is not polled again.
- **The saved key** (#1543): a key that no longer decrypts reads as no key, everywhere, including the connection page.
- **Erasure and retention** (#1541, ADR 0007): an upload is removed once nothing names it (kept when unsure); a draft can be deleted; "Delete all my data" on the connection page erases every record in one guarded D1 batch, refuses while paid work from the last five minutes may still be running, and clears the user's R2 prefix only after an unrefused batch. The design is model-checked: `apps/site/tooling/models/Erasure.tla`, with one configuration per discarded design and its counterexample.
- **The library** (#1551, #1548, #1550): search by prompt text, Newer and Older pages, select mode with bulk download and delete, viewer keys (arrows, F, D, Delete) and Download, dates in the viewer's time zone on every page.
- **Pages and cards** (#1546, #1547, #1549, #1552–#1554): Repeat asks before it spends; a failed image says why and offers a way to try again; group pages show readable prompts; the connection page and chat cards show no raw IDs or stale setup steps.
- **Verification**: the root `npm run check` passes; the Site's suite holds 90% coverage floors; the browser checks (`npm run browser-tests -- e2e` and `verify`) hold WCAG 2.2 AA and the screenshots, and CI runs them on `main` ([`studio.yml`](../../../.github/workflows/studio.yml)).
- **Security, checked by audit**: every D1 statement and R2 key is scoped to the user, including the library search (a bound parameter) and its cursor (decoded by schema, it only narrows the user's own rows); IDs are validated against path traversal; global cross-origin protection; nonce CSP; SSRF guards; bounded uploads with full decode and metadata stripping; constant-time operator token; paid submissions claimed idempotently and never retried.

## Ready for an agent

Filed during the last hand-over, each with acceptance boxes and the `ready-for-agent` label (#1556 and #1579 still `needs-triage`: find out whether a connect failure can follow a sent request before treating it as unsent, and whether the Worker can end a deletion with an interrupt exit):

| Area                                 | Issues                                                 |
| ------------------------------------ | ------------------------------------------------------ |
| Paid-work hardening                  | #1556, #1570, #1571, #1572                             |
| Site code and test tooling           | #1561, #1562, #1563, #1564, #1568, #1576, #1578, #1579 |
| Browser tests (flaky or slow)        | #1565, #1566, #1573, #1575                             |
| Shared lint rules (`project:shared`) | #1557, #1559, #1567, #1569, #1577                      |

#1570 (a slow poll can turn a Ready generation back to Pending) is the one that can cost a user a paid image; take it first.

## Needs a person

- **#1540, first box**: finishing a generation without a client needs a background mechanism (Cron Trigger, Queue or Durable Object alarm, or BFL's `webhook_url`). ChatGPT Sites hosting offers only `d1`, `r2` and `mcp` in `.openai/hosting.json`, and its documentation names no cron, queue or webhook; whether it can is a hosting question to settle and record as an ADR. Until then a result nobody polls within the delivery window is recorded as expired, and the user is told so.
- **ChatGPT verification**: #1405 (verify the plugin in ChatGPT), #1404 (tool list and skill size, waits on that transcript), #1389 (upload through the widget in a real host), #1399.
- **Paid comparisons**: #1364 (whether structured `bounding_boxes` place people better; costs BFL credits).
- **Upstream Effect UI**: #1401 (`VirtualList` reads every rect per scroll), #1470 (end-of-test error names no test); this repository's agents cannot reach Effect-TS/ui.
- **Workers runtime**: #328 (codec permit ticket on Workers).
- **Snapshot Finder ideas** (#617–#624, #626): untriaged feature ideas; #626 asks for the original brief.

## Competitive position

Researched 2026-12-07 against ChatGPT Images 2.5, Gemini Nano Banana 2 / Pro, Photoshop Harmonize with partner Generative Fill, BFL Image Studio, Midjourney V8 and Freepik Spaces / Krea Nodes.

**Strengths to keep**: layout as real geometry from chat (only Photoshop matches placement control, in a separate app); a durable private library beside the chat that now searches and acts in bulk (ChatGPT's image library has no search and loses images with their chat); the guided Walk through questionnaire; groups and repeats for structured exploration; bring-your-own BFL key with no subscription; paid work that never charges twice on an uncertain answer; full erasure in one action.

**Where to match or beat them**, for the owner to decide (some touch standing decisions, such as "no mode inspects or corrects a result automatically"):

1. Likeness repair: a one-tap "fix only the face" revision with FLUX 3.1's mask editing (ChatGPT 2.5 edits only what is asked; Harmonize regenerates faces).
2. Lighting match as an explicit revision step with a few variations (Photoshop Harmonize).
3. Placement you can touch: drag the layout boxes on the scene in the draft card.
4. Fast drafts, then a quality pass of the chosen one, with the per-image cost shown.
5. Version compare in the library (search and bulk actions are done).
6. Saved people and scenes reused across chats (Freepik Spaces, Krea).
7. Plain privacy terms beside the erasure that now exists: photos reach only the user's BFL key and private storage.
8. Export for finishing elsewhere (full resolution, copy to clipboard).
