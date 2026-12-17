# Snapshot Finder MVP: coverage report

This report hands off the Snapshot Finder MVP (#386). It marks each slice story and each acceptance criterion of the brief as **done**, **partial** or **deferred**, and gives the evidence for each: a test file, or the issue comment that lists the tests. It covers branch `claude/dreamy-ptolemy-7uw7g5` at `e285346` (pull request #428), together with the setup docs of #402.

The brief (v1.0, 2026-11-28) is not recorded in the repository or in any issue (#626). Its acceptance criteria AC-01 to AC-22 are taken from the sub-issue boxes that quote them, and its user stories from the sub-issues' "What to build" sections, one story per slice.

## Summary

| Kind                               | Done | Partial | Deferred |
| ---------------------------------- | ---: | ------: | -------: |
| Stories (slices #387 to #401)      |   14 |       1 |        0 |
| Stories deferred from the MVP      |    0 |       0 |        8 |
| Acceptance criteria AC-01 to AC-22 |   21 |       1 |        0 |

The partial items need a browser run: a real page load, scroll, focus and selection. The suites behind every other item pass on this branch:

- `projects/studio/packages/image-search`: 58 files, 542 tests;
- the Site's snapshot suites: 81 files, 499 tests.

Both pass with no provider setting in the environment.

> **Browser `verify` / `capture` run:** passes at 48906aa ("Every page matches its screenshots, passes axe and keeps within the budget"; scripts 277,260 B, stylesheets 13,493 B gzipped). It captured the four snapshot pages and the collection delete dialog at five widths, and fixed four bugs it found: the snapshot pages 404 on a direct load (468abf4), the page heading covering the search (f128361), the loading sweep swallowing tile clicks (17109b0) and a WCAG 2.5.3 name mismatch on every tile (8588bd1). Checked live: AC-13 and AC-22 pass, the ID is selectable (#397), the collection pages and delete dialog work (#398). Still partial: AC-01 (real Commons data confirmed, thumbnails blocked by the sandbox proxy) and #388's loading sweep (#627) and short-tile fallback (#628). The gallery and lightbox are not in the screenshots, because the stand-in answers no provider (#616).

## Live smoke run

Run on 2026-11-30 from `projects/studio/packages/image-search`. Wikimedia was given a generic agent that names no operator, and no Openverse or Flickr setting was set.

```sh
SNAPSHOTS_LIVE=1 WIKIMEDIA_USER_AGENT='StudioSnapshotSmoke/1.0 (live smoke test)' npm run test:live -- --reporter=verbose tests/features/commons tests/features/openverse
```

```
> test:live
> vp test --project live --reporter=verbose tests/features/commons tests/features/openverse


 RUN  v5.1.0 /home/user/flux-person-compose-studio/.claude/worktrees/agent-ae1accbe7f147d405/packages/image-search

stdout | tests/features/openverse/api/openverse-provider.live.test.ts > Openverse provider, live > finds photographs of Germany with previews on the Openverse image host, anonymously or with the client credentials of the environment
[15:03:25.236] INFO (#8): snapshots_live_answer { candidates: 20, continues: true }

 ✓ |live| tests/features/openverse/api/openverse-provider.live.test.ts > Openverse provider, live > finds photographs of Germany with previews on the Openverse image host, anonymously or with the client credentials of the environment 231ms
stdout | tests/features/commons/api/commons-provider.live.test.ts > Commons provider, live > finds photographs of Germany with previews on the Commons image hosts, with the user agent of the environment
[15:03:26.838] INFO (#8): snapshots_live_answer { candidates: 50, continues: true }

 ✓ |live| tests/features/commons/api/commons-provider.live.test.ts > Commons provider, live > finds photographs of Germany with previews on the Commons image hosts, with the user agent of the environment 1840ms

 Test Files  2 passed (2)
      Tests  2 passed (2)
   Start at  15:03:24
   Duration  2.53s (tests 68%, import 28%, transform 4%)
```

The whole `npm run test:live` run also runs the Flickr suite. Without a Flickr key, that suite fails with the typed configuration failure, so the run exits 1 (#625):

```
 ❯ |live| tests/features/flickr/api/flickr-provider.live.test.ts (1 test | 1 failed) 35ms
   ❯ Flickr provider, live (1)
     × finds photographs of Germany with previews on Flickr’s image host, with the key and its confirmed use set in the environment (`FLICKR_API_KEY`, `FLICKR_KEY_USE_CONFIRMED=true`) 20ms

 FAIL  |live| tests/features/flickr/api/flickr-provider.live.test.ts > Flickr provider, live > finds photographs of Germany with previews on Flickr’s image host, with the key and its confirmed use set in the environment (`FLICKR_API_KEY`, `FLICKR_KEY_USE_CONFIRMED=true`)
SnapshotProviderError: Flickr is off in this Studio, so its photographs are not searched.
  _tag: 'SnapshotProviderError',
  provider: 'flickr',
  reason: { _tag: 'ProviderNotConfigured' },

 Test Files  1 failed | 2 passed (3)
      Tests  1 failed | 2 passed (3)
```

(Excerpt: the stack traces are left out.)

Through the Worker (`npm run dev`, migrated, signed in as the local user), a `SearchSnapshots` RPC with the default filters and `pageSize: 12` answered as follows:

| Settings                             | Commons                           | Openverse                                          | Flickr                   | Snapshots shown                                                                         |
| ------------------------------------ | --------------------------------- | -------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------- |
| none set                             | `Failed`, `ProviderNotConfigured` | `Ok`; 80 candidates, all dropped by capture date   | `Failed`, not configured | 0 (6 requests, budget spent)                                                            |
| `WIKIMEDIA_USER_AGENT` only          | `Ok`                              | `Ok`                                               | `Failed`, not configured | 12 of 22 candidates (10 dropped by capture date), such as `commons:204051108`, CC BY-SA |
| `.env.example` as is, plus the agent | `Ok`                              | `Ok`, anonymous (empty credentials count as unset) | `Failed`, not configured | 12                                                                                      |

Flickr was not run live: no key is configured.

## Setup

- **Install, run, migrate and test commands:** [`projects/studio/apps/site/README.md`, Usage](../apps/site/README.md#usage) and [Signing in locally](../apps/site/README.md#signing-in-locally).
- **Provider settings:** [`projects/studio/apps/site/README.md`, Settings](../apps/site/README.md#settings), which covers what each setting does and what happens without it; the live smoke commands are in [`projects/studio/apps/site/AGENTS.md`, Local setup traps](../apps/site/AGENTS.md#local-setup-traps).
- **Hosted secrets:** [`projects/studio/docs/sites-deployment.md`, Configure hosting](sites-deployment.md#configure-hosting).
- **Local placeholders:** `projects/studio/apps/site/.env.example`.
- **How each adapter reads its setting:** [`projects/studio/packages/image-search/README.md`, Settings](../packages/image-search/README.md#settings).

No provider setting is required for the Worker to start. `WIKIMEDIA_USER_AGENT` is needed for Commons. Without it, the gallery stays empty, because Openverse states no capture dates.

The Workers Cache API keeps provider responses only on a custom domain or route, never on `*.workers.dev` (#563).

## Stories

| #    | Story                                                 | Status  | Evidence                                                                                                                                                                                    |
| ---- | ----------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #387 | Justified-rows layout for the virtual grid            | done    | `projects/studio/packages/ui/tests/shared/model/justified-rows.test.ts`, `justified-virtual-grid.{scene,browser,}.test.ts`; #387 comment of 2026-11-29                                      |
| #388 | Live Commons gallery at `/snapshots`                  | partial | AC-01 and the tile's loading placeholder need a browser; `/snapshots` 404s on a direct load at `e285346` (Known bugs). #388 comments of 2026-11-30                                          |
| #389 | Strict filters that explain themselves                | done    | `projects/studio/packages/image-search/tests/shared/model/eligibility*.test.ts`, `licence.test.ts`, `snapshot-search.paging.test.ts`; `snapshots-page.scene.test.ts`                        |
| #390 | Geography with location evidence                      | done    | `commons-provider.location.test.ts`, `snapshot-location.test.ts`, `location-filter.test.ts`, `snapshot-search.location.test.ts`; #390 comment                                               |
| #391 | Scene presets and German/English query mapping        | done    | `scene.test.ts`, `search-query.test.ts`, `snapshot-search.query.test.ts`, `snapshot-query.test.ts`; #391 comment                                                                            |
| #392 | Detail lightbox                                       | done    | AC-21, the shortcuts, the lazy detail and sanitizing: unit and scene tests. AC-13 and AC-22: checked live in the browser run (48906aa). #392 comments                                       |
| #393 | Openverse and a unified multi-provider feed           | done    | `snapshot-search.providers*.test.ts`, `snapshots-page.paging.scene.test.ts`, `snapshots-page.refilter.play.test.ts`, `cached-http-client.test.ts`; #393 comments                            |
| #394 | Original download with attribution manifest           | done    | `snapshot-file-source*.test.ts`, `studio-router.snapshot-downloads*.test.ts`, `snapshot-manifest.test.ts`; #394 comment. The lightbox links and the `D` key await the browser run           |
| #395 | Favorites, rejection and preferences                  | done    | `sql-snapshot-choices.test.ts`, `snapshots-page.choices.scene.test.ts`, `snapshots-page.favorites.scene.test.ts`, `snapshots-page.defaults.scene.test.ts`; #395 comment                     |
| #396 | Flickr adapter, off unless configured                 | done    | `snapshot-search.flickr.test.ts`, `flickr-provider*.test.ts`; #396 comment. Not run live (no key), and its fixtures follow the documented API shapes, not captured answers                  |
| #397 | Copy a snapshot ID to use it in ChatGPT               | done    | Copy ID, the `C` key and a pasted `?snapshot=`: tests. The ID is selectable and copies by hand: checked live (48906aa). #397 comments                                                       |
| #398 | Collections                                           | done    | `tests/app/d1-database.test.ts`, `sql-snapshot-collections*.test.ts`, `snapshots-page.collection.scene.test.ts`; #398 comment                                                               |
| #399 | Attach a snapshot as a draft's scene, with provenance | done    | `studio-service.snapshot-scene*.test.ts`, `result-credit.test.ts`, `studio-router.scene-credit.test.ts`; #399 comments (provenance needs no SQL migration)                                  |
| #400 | MCP tools to find and attach snapshots                | done    | `mcp-server.snapshot-*.test.ts`, `tool-definitions.snapshot-tools.test.ts`, the TLA+ model in `projects/studio/packages/image-search/tooling/models/`; #400 comment                         |
| #401 | Plugin skill: use a snapshot as the scene             | done    | `projects/studio/apps/plugin/chatgpt/skills/flux-person-compose-studio/references/snapshot-scenes.md`, validated by `@microeinhundert/agent-plugin-cli`; no automated behaviour test (#608) |

### Deferred stories

| Story                                                          | Status   | Issue |
| -------------------------------------------------------------- | -------- | ----- |
| Mapillary provider, off unless configured                      | deferred | #617  |
| Import your own photographs as a local source                  | deferred | #618  |
| Choose the search area on a map                                | deferred | #619  |
| Automated visual screening and a suitability score             | deferred | #620  |
| Batch export of originals with JSON sidecars                   | deferred | #621  |
| Saved searches                                                 | deferred | #622  |
| Filter rejected snapshots out during the search, on the server | deferred | #623  |
| Perceptual deduplication across providers and re-uploads       | deferred | #624  |

The brief's "P2 sources" are deferred too. They cannot be named until the brief is recorded (#626).

### Visual screening that still needs manual review

The finder judges authenticity from metadata only:

- EXIF device and software;
- categories and tags;
- the creator's own statement, shown as _creator-declared SOOC_ and never as verified.

Nothing inspects the pixels. These checks are left to the user's eye, in the lightbox, and to the model's, through `snapshot_inspect`:

- **Authenticity:** AI-generated images or composites without metadata saying so.
- **Watermarks.**
- **Blur:** motion or focus.
- **Compression:** heavy JPEG artefacts or upscaled previews.

The person-placement suitability is the user's manual rating. All of this is deferred to #620.

## Acceptance criteria

| AC    | Criterion (as quoted in the sub-issues)                                                                                         | Status  | Evidence                                                                                                                                                                                                                                            |
| ----- | ------------------------------------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01 | A fresh install shows real Commons photos at `/snapshots`, Germany and the five-year window by default, no mock photos          | partial | The live smoke run above shows real Commons snapshots through the Worker's RPC. The default search: `snapshot-query.test.ts`, `snapshots-page.location.scene.test.ts`. Still open: the page on a direct load (404 at `e285346`) and the browser run |
| AC-02 | Both providers share one gallery and one detail layout, with source attribution and provider status                             | done    | `snapshot-search.providers.test.ts`, `snapshots-page.providers.scene.test.ts`, `openverse-provider.detail.test.ts`, `snapshot-lightbox-panel.scene.test.ts`                                                                                         |
| AC-03 | Captured 2021-11-27 is excluded and 2021-11-28 passes on 2026-11-28, whatever the upload date                                   | done    | `projects/studio/packages/image-search/tests/shared/model/capture-window.test.ts`, `projects/studio/apps/site/tests/app/rpc/rpc-handlers.snapshots.test.ts`                                                                                         |
| AC-04 | Unknown, future, conflicting or boundary-ambiguous capture dates are excluded in strict mode                                    | done    | `capture-window.test.ts`                                                                                                                                                                                                                            |
| AC-05 | An uploader in Germany without capture-location evidence is no German match                                                     | done    | `commons-provider.location.test.ts`                                                                                                                                                                                                                 |
| AC-06 | A 4000×3000 original passes 6 MP; a 1024 px preview or unknown original dimensions do not                                       | done    | `projects/studio/packages/image-search/tests/shared/model/eligibility.test.ts` ("judges a $width by $height original against $minMegapixels megapixels", "reads the resolution from the original, never the preview")                               |
| AC-07 | A creator's SOOC statement shows as _creator-declared SOOC_; EXIF without editing evidence shows no guarantee                   | done    | `commons-provider.authenticity.test.ts`; `flickr-provider.test.ts` ("never takes the owner tag sooc as proof …")                                                                                                                                    |
| AC-08 | Known AI-generated artwork, stylized tags and heavy processing are excluded or ranked down; unknown stays reviewable            | done    | `commons-provider.authenticity.test.ts`, `eligibility.source.test.ts` ("judges a $status snapshot under the $authenticity filter"), `eligibility.test.ts` (ranking)                                                                                 |
| AC-09 | Commercial mode admits CC BY and CC BY-SA and excludes CC BY-NC and ND, each with its obligations                               | done    | `licence.test.ts`, `eligibility.test.ts` ("judges a $kind licence in $licenceMode mode")                                                                                                                                                            |
| AC-10 | Unknown or conflicting reuse rights make the download fail closed, the source page stays reachable                              | done    | `studio-router.snapshot-downloads.test.ts`, `snapshot-rights.test.ts`, `snapshot-lightbox-download.scene.test.ts`; #394 comment                                                                                                                     |
| AC-11 | A downloaded original matches the source byte for byte, with extension, MIME type and manifest; never a silent smaller file     | done    | `snapshot-file-source.test.ts` (SHA-256), `snapshot-file-format.test.ts`, `snapshot-download-target.test.ts`, `studio-service.snapshot-download.test.ts`                                                                                            |
| AC-12 | A blocked original or provider restriction is explained, not circumvented; a variant is offered only when allowed               | done    | `studio-service.snapshot-download.test.ts`, `snapshot-rights.test.ts`, `snapshot-download-notes.test.ts`                                                                                                                                            |
| AC-13 | Opening, closing and moving keep the scroll position and filters; the manual rating is saved                                    | done    | Rating: `sql-snapshot-choices.test.ts`, `snapshot-assessment.scene.test.ts`. Navigation: `snapshots-page.lightbox.scene.test.ts`, and checked live: scroll position and `?country=AT` kept through open, next and close (48906aa)                   |
| AC-14 | A favorite, a rejection with undo and a collection survive a restart                                                            | done    | `sql-snapshot-choices.test.ts`, `snapshots-page.choices.scene.test.ts`, `tests/app/d1-database.test.ts` (workerd restarted on persisted files)                                                                                                      |
| AC-15 | A repeated origin renders once, and infinite scroll never restarts from page one                                                | done    | `snapshot-search.providers.test.ts`, `snapshots-page.paging.scene.test.ts`                                                                                                                                                                          |
| AC-16 | A timeout or 429 leaves the other provider working, names the provider, bounds requests, honours Retry-After                    | done    | `snapshot-search.providers.failures.test.ts`, `snapshot-search.blocks.test.ts`, `snapshots-page.providers.scene.test.ts`                                                                                                                            |
| AC-17 | Without a valid Flickr key the app works on Commons and Openverse, shows the issue and makes no Flickr request                  | done    | `snapshot-search.flickr.test.ts`, `flickr-provider.settings.test.ts`; also the live Worker run above                                                                                                                                                |
| AC-18 | An unsafe redirect, unsupported MIME type or oversized file is refused safely                                                   | done    | `snapshot-file-source.addresses.test.ts`, `snapshot-file-source.test.ts`, `snapshot-download-target.test.ts`                                                                                                                                        |
| AC-19 | A filter change while a search is pending never lets outdated results overwrite the gallery                                     | done    | `projects/studio/apps/site/tests/pages/snapshots/snapshots-page/snapshots-page.refilter.play.test.ts`                                                                                                                                               |
| AC-20 | An empty result names its active constraints and per-rule drop counts, and offers explicit relaxation                           | done    | `snapshots-page.scene.test.ts` ("names what the search looked for and why nothing passed, and offers to widen the search, one constraint at a time")                                                                                                |
| AC-21 | A selected snapshot shows its dimensions, evidence, creator, source link, licence and download variant; missing reads _unknown_ | done    | `snapshot-detail-facts.test.ts`, `snapshot-lightbox-panel.scene.test.ts`, `commons-provider.detail.test.ts`                                                                                                                                         |
| AC-22 | A keyboard-only user can search, filter, move through the gallery, and open and close the detail                                | done    | `snapshot-lightbox.scene.test.ts`, `snapshots-page.scene.test.ts`, and a live keyboard-only walk: search, chips, filters, tiles, open, next, Escape twice, focus back to the tile (48906aa)                                                         |

Two slice boxes outside AC-01 to AC-22 are open too, and both wait on the browser run:

- the snapshot tile's loading placeholder (#388);
- selecting the snapshot ID by hand (#397).

## Known bugs and unresolved decisions

### Bugs

- **`/snapshots` and its sibling pages answer 404 on a direct load at `e285346`.** `pageRoutes` in `projects/studio/apps/site/src/app/http/pages-controller.ts` registers no snapshot page. Navigating inside the app works, but a reload, a shared search link or a pasted `?snapshot=` link does not. It was found by the parallel browser run (#616), and commit `468abf4` ("serve the Snapshot Finder's pages on a direct load") fixes it on that branch.
- **The lightbox's → stops at the last loaded snapshot** instead of loading the next page (#564).
- **A shared link with over-long search words silently loses them** (#560).
- **The favorites view silently drops favorites past 500** (#612).
- **`snapshot_inspect` buffers preview bytes before it takes the codec permit** (#611).
- **A refused snapshot download does not name the snapshot ID** (#591). No test proves that the real providers name the ID in their not-found failure (#593).
- **Typed RPC failures are logged as request defects**, without their reason (#429).
- **The first gallery search waits out the 300 ms search pause** on every visit (#580).
- **The browser tests' stand-in answers no snapshot provider** (#616). So `capture`, `verify` and `e2e` never see a tile, the lightbox or its panels.
- **`npm run test:live` always fails without a Flickr key** (#625).

### Known limits, from the issue comments

- **Old cursors** (#400): a cursor older than the provider cache, about 10 minutes, may repeat or skip a few results when the providers' answers changed.
- **Dead providers** (#400): a provider that stays unavailable for good keeps the cursor alive, with empty pages, once the others have ended.
- **One-off invalid answers** ([`projects/studio/packages/image-search/README.md`, Limits](../packages/image-search/README.md#limits)): one invalid response ends that provider's results for the rest of the search.
- **Private-address redirects** (#394): the tests cover a private address on the first redirect only. Every hop runs the same vetting, but no test puts the address on hop 2 or 3.
- **Collections** (#398): adding a snapshot to a collection straight from the grid is not built; the tile's button opens the lightbox.
- **Licence mode in the lightbox** (#395): the lightbox's licence-mode source has no test of its own.
- **Flickr is untested live**: its fixtures follow the documented API shapes, not captured answers, and its `bbox` and `tags` mapping is unverified against the live API. Commons's `nearcoord:` term is unverified against the live search as well ([`projects/studio/packages/image-search/AGENTS.md`, Provider facts the code does not confess](../packages/image-search/AGENTS.md#provider-facts-the-code-does-not-confess)).
- **Geography**: the bundled boundaries cover 20 European countries, with no Nordic, Baltic or eastern countries yet. A camera there reads as _unknown_.
- **Plugin skill**: it has no eval harness for the behaviours it promises (#608), and its snapshot ID grammar is copied by hand (#609).
- **Provider cache**: it works only on a custom domain or route, and whether the hosted Sites domain keeps it is unverified (#563).

### Decisions taken, and still open to review

- **Repeated photographs.** A photograph that two providers list under different IDs may show twice with one `originKey`. This is accepted: the gallery and `snapshot_search` clients deduplicate by `originKey`, and two expected-fail configurations of the TLA+ model in `projects/studio/packages/image-search/tooling/models/` pin it. Perceptual deduplication is deferred (#624).
- **Openverse dates.** Openverse states no capture date. Its photographs pass the strict date rule only through a Commons origin, so without `WIKIMEDIA_USER_AGENT` the gallery is empty. The live run spent 6 requests on 80 Openverse candidates and showed none.
- **Provenance storage.** The scene's provenance is stored as an optional key on the image reference, with no SQL migration (#399, comment of 2026-11-30).
- **Rejections** are hidden by the gallery on the client, not by the search (#623).
- **The brief.** It is not recorded anywhere, so this report cannot prove that it lists every story and criterion (#626).
