# Snapshot search paging: TLA+ model

A model of how `searchSnapshots` pages through several providers with one stateless cursor, checked with
[everystate](../../../../../../.agents/skills/formal-verification/SKILL.md) (a TLC-compatible model checker, no Java).

## Run it

From the package (everystate reads `SnapshotPaging.cfg` beside the model; any other configuration needs `-config` with an absolute path):

```sh
npx everystate tooling/models/SnapshotPaging.tla
npx everystate -config "$PWD/tooling/models/SnapshotPagingThree.cfg" tooling/models/SnapshotPaging.tla
```

Every configuration models the code as it is (`PermEnds` and `SkipByIds` `TRUE`). Those without `Duplicate` in their name must exit 0; the
`SnapshotPagingDuplicate*.cfg` configurations pin the two duplicate cases the design accepts and must exit 12.

| Configuration                             | Layout     | PageSize | MaxTrans | MaxPerm | Checks                                           | Last result                    |
| ----------------------------------------- | ---------- | -------- | -------- | ------- | ------------------------------------------------ | ------------------------------ |
| `SnapshotPaging.cfg`                      | aligned    | 2        | 2        | 1       | `NoSkip`, `Terminates`                           | 229 distinct states, no error  |
| `SnapshotPagingPageSize1.cfg`             | aligned    | 1        | 2        | 1       | `NoSkip`, `Terminates`                           | 545 distinct states, no error  |
| `SnapshotPagingThree.cfg`                 | three      | 2        | 2        | 1       | `NoSkip`, `Terminates`                           | 1582 distinct states, no error |
| `SnapshotPagingMisaligned.cfg`            | misaligned | 2        | 2        | 1       | `NoSkip`, `Terminates`                           | 294 distinct states, no error  |
| `SnapshotPagingNoTransient.cfg`           | aligned    | 2        | 0        | 1       | `NoRepeat`, `MergedOnce`, `NoSkip`, `Terminates` | 22 distinct states, no error   |
| `SnapshotPagingNoTransientPageSize1.cfg`  | aligned    | 1        | 0        | 1       | `NoRepeat`, `MergedOnce`, `NoSkip`, `Terminates` | 37 distinct states, no error   |
| `SnapshotPagingNoTransientThree.cfg`      | three      | 2        | 0        | 1       | `NoRepeat`, `MergedOnce`, `NoSkip`, `Terminates` | 46 distinct states, no error   |
| `SnapshotPagingNoTransientMisaligned.cfg` | misaligned | 2        | 0        | 1       | `NoRepeat`, `NoSkip`, `Terminates`               | 33 distinct states, no error   |
| `SnapshotPagingDuplicateAfterFailure.cfg` | misaligned | 2        | 1        | 0       | `NoRepeat`                                       | exit 12, `NoRepeat` violated   |
| `SnapshotPagingDuplicateAcrossPages.cfg`  | misaligned | 2        | 0        | 0       | `MergedOnce`                                     | exit 12, `MergedOnce` violated |

## Properties

- `NoSkip`: at the end, every photograph of a provider that kept answering was shown. It holds with transient failures, a provider that
  breaks for good, and every page size and layout checked. A search never stalls: `Terminates` (the client reaches the end) holds too.
- `NoRepeat`: a photograph only one provider lists is never shown on two pages. `MergedOnce`: a photograph two providers list is shown once.
  Both hold while no provider fails transiently (`SnapshotPagingNoTransient*.cfg`; `MergedOnce` only where both list it on the same page index).
- They do not hold, by design, in two cases, which the clients absorb because every listing of a photograph has the same origin key (the
  gallery shows a key once, and `snapshot_search` summaries carry it as `originKey`):
  - a provider fails transiently (unavailable, rate-limited, blocked): the round is taken from the providers that answered, the failed provider
    keeps its position, and its photographs, those of the round it already showed included, come on a later page
    (`SnapshotPagingDuplicateAfterFailure.cfg`);
  - two providers list one photograph on different page indexes (`SnapshotPagingDuplicateAcrossPages.cfg`): a stateless cursor cannot know
    that the first page showed it.

## What each action stands for

All paths are under `projects/studio/packages/image-search/src/shared/`.

| Model                                | Code                                                                                                                                            |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `Request`                            | `searchSnapshots`, `positionAfter`, `firstScan` (`lib/snapshot-search.ts`, `lib/search-position.ts`, `lib/snapshot-scan.ts`)                    |
| `Round`                              | `scanProviders`, `askProvider`, `isAsked` (`lib/snapshot-search.ts`, `lib/snapshot-scan.ts`), `takeAnswers` (`lib/snapshot-round.ts`)           |
| `Dedupe`, `Take`, `Cands`            | `dedupeSnapshots` (`model/snapshot-origins.ts`), `takeCandidates`, `takeInto`, `takeRound` (`lib/snapshot-round.ts`, `lib/snapshot-scan.ts`)    |
| partial round (`sRound`, `sSkipIds`) | `takeRound`, `shownAfter` (`lib/snapshot-round.ts`); `ResumedRound` (`model/snapshot-cursor.ts`)                                                |
| `finishRound` branch                 | `finishRound`, `advanceTrack` (`lib/snapshot-round.ts`)                                                                                         |
| `Finish`, `PermEnds`                 | `pageOf`, `nextCursorField`, `resumedEntries` (`lib/snapshot-search.ts`, `lib/search-position.ts`), `cursorPositionOf` (`lib/snapshot-scan.ts`) |
| `ScanDone`                           | `isScanDone`, `isStopping` (`lib/snapshot-scan.ts`)                                                                                             |

`Layout`, `PageSize`, `Budget` (`REQUEST_BUDGET`), `MaxTrans` (transient failures over the whole run, blocked requests included) and
`MaxPerm` (providers that break for good) bound the model.

## Bounds and assumptions

- Two providers (`commons`, `openverse`), three in the `three` layout; pages of at most two photographs; a photograph shared by providers is
  `x`; every photograph is eligible. A candidate that fails the rules is judged again, and dropped again, on a resumed page; the model has none.
- A provider's pages are stable within the cache window (about ten minutes): asking the same page again answers the same photographs. A
  cursor older than that may repeat or skip a few results; the model does not cover it.
- `ProviderBlocks` (a wait a provider asked for) is a transient failure of that request. The model does not advance time.
- The search fails when every provider failed; the client retries the same cursor.
- `Terminates` assumes every transient failure ends. A provider that stays unavailable for good keeps its position, so once the others
  have ended, every page is empty with the same `nextCursor` until it answers again; the model bounds transient failures (`MaxTrans`).
- A provider's page holds at most the page size it is asked for; a longer one is refused as an invalid response (`requireContinuationFits`),
  so a round never holds more than `MAX_ROUND_CANDIDATES` keys.

## When to run it again

After a change to `lib/snapshot-round.ts`, `lib/snapshot-scan.ts`, `lib/snapshot-search.ts`, `lib/search-position.ts` or `model/snapshot-cursor.ts`, run the configurations again.
