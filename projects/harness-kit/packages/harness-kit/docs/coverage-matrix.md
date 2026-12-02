# Coverage matrix

Part of the [`@microeinhundert/harness-kit` documentation](../README.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** the coverage matrix maps every case of the reference harness's inventory to the tests that prove the kit handles it, or to a reason it is left out. A check fails when a case has neither, so no behaviour of the old harness is dropped silently.

## The coverage matrix tracks every case of the reference harness

`tooling/coverage-matrix/coverage-matrix.json` gives every `###` entry of `projects/harness-kit/docs/reference-harness/inventory/` a neutral id (`<inventory>/<entry>`) and every leaf of its "Edge cases covered" list one more (`<inventory>/<entry>/<n>`, the n-th leaf). A row names its heading or case by a fingerprint, the first 12 hexadecimal digits of the SHA-256 digest of its text (the case as its path of list items, whitespace collapsed), so the matrix quotes none of the reference harness's text and its names, and a reworded case no longer matches its row.

Each row maps to `{ "tests": ["<test file> > <test title>", …] }` (the file relative to this package; a test of a sibling package, such as the parser cases `@microeinhundert/harness-kit-shell-syntax` proves, as `../shell-syntax/tests/…`), to `{ "waived": "<reason>" }` (a `spec.md` §8 known gap, or out of v1 scope: the §5 recipes, the §6 maintenance commands, P3, P17 and P19, which are #667) or to `{ "planned": <n> }`, the open ticket of spec #643 (#645–#666, #706, the tracker command line, and #729, the comments of `tracker show`) that will prove it.

A ticket flips its rows from `planned` to the tests that prove them; v1 is done when no row is `planned`. Ids are never renumbered or reused.

`tests/tooling/coverage-matrix/coverage-check.test.ts` fails on an inventory entry or edge case with no id, a row that names none, an id that maps to nothing, a test id whose file does not declare that title (`it(…)`, `it.effect(…)`, `test(…)` with a literal title, read from the file's syntax tree by `tooling/coverage-matrix/test-titles.ts`; a row of an `each` table of literal rows is named `<test file> > <title template> [<row name>]`, the title as written, `$field`s and all, and the row's literal `name` field, so a table row that proves a case carries a `name`), a planned issue outside the spec's tickets, and a row still planned on a closed issue.

The problems name the inventory text of an unmapped case with its fingerprint.

Issue states come from the `IssueStates` service: the unit suite gives it a fixed source, so it needs no network; `npm run tracker:check` runs the same check on `IssueStates.layerNoDeps`, which asks `gh api` (signed in, or `GH_TOKEN`) about the repository the `repository` field of `package.json` names, and is the one to run before a ticket closes; CI runs it too, as the `tracker:check` task in the Tasks job of `.github/workflows/ci.yml`, with the run's token, which may only read issues, and a red run lists each closed issue with the ids still planned on it.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                       | Where                            |
| -------------------------- | -------------------------------- |
| The matrix and its tooling | `tooling/coverage-matrix/`       |
| Its check                  | `tests/tooling/coverage-matrix/` |

### Files named on this page

| Symbol | File                                         |
| ------ | -------------------------------------------- |
| —      | `tooling/coverage-matrix/inventory-cases.ts` |
