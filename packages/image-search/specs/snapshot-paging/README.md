# Snapshot search paging: TLA+ model

A model of how `searchSnapshots` pages through several providers with one stateless cursor, checked with
[everystate](../../../../.agents/skills/formal-verification/SKILL.md) (a TLC-compatible model checker, no Java).

## Run it

From this folder (everystate resolves `-config` against its own working directory, so pass absolute paths):

```sh
npx everystate -config "$PWD/Fixed.cfg" "$PWD/SnapshotPaging.tla"
```

Every `Fixed*.cfg` is the code as it is now (all four flags `TRUE`); each must exit 0, except `Fixed-Misaligned.cfg`, which must
exit 12 on `MergedOnce` (below). Last output:

| Configuration                             | Layout     | PageSize | MaxTrans | MaxPerm | Result                                     |
| ----------------------------------------- | ---------- | -------- | -------- | ------- | ------------------------------------------ |
| `Fixed.cfg`                               | aligned    | 2        | 2        | 1       | 132 states, no error                       |
| `Fixed-PageSize1.cfg`                     | aligned    | 1        | 2        | 1       | 195 states, no error                       |
| `Fixed-Three.cfg`                         | three      | 2        | 2        | 1       | 429 states, no error                       |
| `Fixed-Misaligned-NoRepeat.cfg`           | misaligned | 2        | 2        | 1       | 221 states, no error                       |
| `Fixed-Misaligned-NoRepeat-PageSize1.cfg` | misaligned | 1        | 2        | 1       | 288 states, no error                       |
| `Fixed-Misaligned.cfg`                    | misaligned | 2        | 0        | 0       | exit 12, `MergedOnce` violated (by design) |

## Properties

- `NoRepeat`: a photograph only one provider lists is never shown on two pages.
- `MergedOnce`: a photograph two providers list is shown once. It holds when both list it on the same page index (`aligned`, `three`).
  It cannot hold when one provider lists it on its first page and the other on its second (`misaligned`): a stateless cursor cannot know
  the first page showed it. The Site's gallery shows it once by its origin key, and `snapshot_search` summaries carry that key.
- `NoSkip`: at the end, every photograph of a provider that kept answering was shown.
- `Terminates`: the client reaches the end of the search (`<>Done`).

## What each action stands for

All paths are under `packages/image-search/src/shared/`.

| Model                                  | Code                                                                                                                                            |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `Request`                              | `searchSnapshots`, `positionAfter`, `firstScan` (`lib/snapshot-search.ts`, `lib/search-position.ts`, `lib/snapshot-scan.ts`)                    |
| `Round`                                | `scanProviders`, `askProvider`, `isAsked` (`lib/snapshot-search.ts`, `lib/snapshot-scan.ts`) and `takeAnswers` (`lib/snapshot-round.ts`)        |
| `Stall` (`StallFresh`, `PermFinishes`) | `isStalling`, `isWaitedFor`, `formsRound` (`lib/snapshot-round.ts`), `isTransientFailure` (`lib/snapshot-scan.ts`)                              |
| `Dedupe`, `Take`, `Cands`              | `dedupeSnapshots` (`model/snapshot-origins.ts`), `takeCandidates`, `takeInto`, `takeRound` (`lib/snapshot-round.ts`, `lib/snapshot-scan.ts`)    |
| partial round (`sRound`, `sSkipIds`)   | `takeRound`, `shownAfter` (`lib/snapshot-round.ts`); `ResumedRound` (`model/snapshot-cursor.ts`)                                                |
| `finishRound` branch                   | `finishRound`, `advanceTrack` (`lib/snapshot-round.ts`)                                                                                         |
| `Finish`, `PermEnds`                   | `pageOf`, `nextCursorField`, `resumedEntries` (`lib/snapshot-search.ts`, `lib/search-position.ts`), `cursorPositionOf` (`lib/snapshot-scan.ts`) |
| `ScanDone`                             | `isScanDone`, `isStopping`, `isStalled` (`lib/snapshot-scan.ts`)                                                                                |

`Layout`, `PageSize`, `Budget` (`REQUEST_BUDGET`), `MaxTrans` (transient failures over the whole run, blocked requests included) and
`MaxPerm` (providers that break for good) bound the model.

## Bounds and assumptions

- Two providers (`commons`, `openverse`), three in the `three` layout; pages of at most two photographs; a photograph shared by providers is
  `x`; every photograph is eligible. A candidate that fails the rules is judged again, and dropped again, on a resumed page; the model
  has none.
- A provider's pages are stable within the cache window (about ten minutes): asking the same page again answers the same photographs.
  A cursor older than that may repeat or skip a few results; the model does not cover it.
- `ProviderBlocks` (a wait a provider asked for) is a transient failure of that request. The model does not advance time.
- The search fails when every provider failed; the client retries the same cursor.

## Last confirmed against the code

Commit `f0bc5de`. Change `lib/snapshot-round.ts`, `lib/snapshot-scan.ts`, `lib/snapshot-search.ts`, `lib/search-position.ts` or
`model/snapshot-cursor.ts`, and run the configurations again.
