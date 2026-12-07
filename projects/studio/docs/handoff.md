# Studio handoff

The state of the Studio for the next person or agent who takes it over: what works, what is in flight, what only a person can do, and where the product stands against its competitors. The live status of each piece of work is its GitHub issue (label `project:studio`); this page says how they fit together. Update it when you hand the project over.

_Last updated: 2026-12-07._

## What exists and works

- **The Site** ([`apps/site/`](../apps/site/)): a Cloudflare Worker on ChatGPT Sites serving the private pages (connection, library, groups, results, snapshots), the MCP server at `POST /mcp` with its widget cards (`DraftCard`, `ResultCard`, `SnapshotCard`), BFL FLUX 3.1 Image generation with layout bounding boxes, D1 records and R2 images, and per-user BFL keys encrypted with AES-GCM.
- **The plugin** ([`apps/plugin/`](../apps/plugin/)): the app-backed ChatGPT plugin and its `flux-person-compose-studio` skill, which drives a composition in two modes, Surprise me and Walk through.
- **Verification**: the Site's `npm run check` passes (506 test files, 2,859 tests, 90% coverage floors); the browser checks (`npm run browser-tests -- e2e` and `verify`) hold WCAG 2.2 AA and the screenshots; CI runs them on `main` ([`studio.yml`](../../../.github/workflows/studio.yml)).
- **Security, checked by audit (2026-12-07)**: every D1 statement and R2 key is scoped to the user; IDs are validated against path traversal; global cross-origin protection; nonce CSP; SSRF guards (https only, no IP literals, every redirect hop vetted); bounded uploads with full decode and metadata stripping; constant-time operator token; paid submissions claimed idempotently and never retried.

## In flight (this hand-over)

| Area                                     | Issues                    |
| ---------------------------------------- | ------------------------- |
| Paid-submission outcomes and the key     | #1539, #1542, #1543       |
| Viewer, failed images, paid confirmation | #1546, #1547, #1548       |
| Pages and chat cards                     | #1549, #1550, #1552–#1554 |
| Upload retention and delete-all-my-data  | #1541                     |
| Library search, bulk actions, pagination | #1551                     |
| Papercuts                                | #1544, #1545, #1555       |

## Needs a person

- **#1540**: a paid result is lost when no client polls before BFL's delivery URL expires. Finishing a generation without a client needs a background mechanism (Cron Trigger, Queue or Durable Object alarm, or BFL's `webhook_url`); whether ChatGPT Sites hosting offers one is a hosting question to settle and record as an ADR.
- **ChatGPT verification**: #1405 (verify the plugin in ChatGPT), #1404 (tool list and skill size, waits on that transcript), #1389 (upload through the widget in a real host), #1399.
- **Paid comparisons**: #1364 (whether structured `bounding_boxes` place people better; costs BFL credits).
- **Upstream Effect UI**: #1401 (`VirtualList` reads every rect per scroll), #1470 (end-of-test error names no test); this repository's agents cannot reach Effect-TS/ui.
- **Workers runtime**: #328 (codec permit ticket on Workers).
- **Snapshot Finder ideas** (#617–#624, #626): untriaged feature ideas; #626 asks for the original brief.

## Competitive position

Researched 2026-12-07 against ChatGPT Images 2.5, Gemini Nano Banana 2 / Pro, Photoshop Harmonize with partner Generative Fill, BFL Image Studio, Midjourney V8 and Freepik Spaces / Krea Nodes.

**Strengths to keep**: layout as real geometry from chat (only Photoshop matches placement control, in a separate app); a durable private library beside the chat (ChatGPT's image library has no search and loses images with their chat); the guided Walk through questionnaire; groups and repeats for structured exploration; bring-your-own BFL key with no subscription.

**Where to match or beat them**, for the owner to decide (some touch standing decisions, such as "no mode inspects or corrects a result automatically"):

1. Likeness repair: a one-tap "fix only the face" revision with FLUX 3.1's mask editing (ChatGPT 2.5 edits only what is asked; Harmonize regenerates faces).
2. Lighting match as an explicit revision step with a few variations (Photoshop Harmonize).
3. Placement you can touch: drag the layout boxes on the scene in the draft card.
4. Fast drafts, then a quality pass of the chosen one, with the per-image cost shown.
5. A library that beats ChatGPT's: search and bulk actions (#1551), version compare.
6. Saved people and scenes reused across chats (Freepik Spaces, Krea).
7. Plain privacy terms and full erasure (#1541): photos reach only the user's BFL key and private storage.
8. Export for finishing elsewhere (full resolution, copy to clipboard).
