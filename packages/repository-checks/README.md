# @microeinhundert/repository-checks

This repository's own Checks: the ones that encode its own conventions and files, which ADR 0030 (in the repository's `docs/adr/`) keeps out of the built-ins of `@microeinhundert/workspace-checks`. Each is built with `checkConstructor` of [`@microeinhundert/workspace-checks`](../../projects/workspace-checks/packages/workspace-checks/README.md). None takes options. The package is private and never published.

## Usage

`REPOSITORY_CHECKS` is the list of the Checks, each under its constructor's name, to place in the `checks` of a `workspace-checks.config.ts` as Checks written in code. Each constructor is exported too (`PRIMITIVE_MAP_CONSTRUCTOR`, `COVERAGE_SCRIPTS_CONSTRUCTOR`, `CI_COVERS_CHECK_CONSTRUCTOR`, `PINNED_ACTIONS_CONSTRUCTOR`, `SAVED_CACHE_KEYS_CONSTRUCTOR`, `CI_CALLER_PERMISSIONS_CONSTRUCTOR`, `GLOB_COPIES_CONSTRUCTOR`).

```ts
import { REPOSITORY_CHECKS } from '@microeinhundert/repository-checks';

export default { checks: [...REPOSITORY_CHECKS] };
```

## Reference

| Check                   | What it checks                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `primitive-map`         | The Effect playbook's [primitive map](../../.agents/skills/effect/references/primitive-map.md): every module it names exists in the installed packages and is exported, every `node_modules/` path it names exists, every task lists its modules in the form the check reads, and every command it shows is a single read-only `grep`, `find` or `sed -n`, so the map fails when an Effect upgrade renames or removes a module. A checkout without `node_modules` is reported alone. |
| `coverage-scripts`      | Every workspace package's `test:coverage` script is `HOUSE_COVERAGE=true vp test` (other environment assignments allowed), so the arguments after `npm run test:coverage --` (`run <files>`, `--coverage.include=<file>`) read as they would after `vp test`; a script ending in a flag takes a trailing `run` as that flag's value or a file filter.                                                                                                                                |
| `ci-covers-check`       | Every task the root `check` script runs with `turbo run` is run by a step of `.github/workflows/ci.yml`, its `test` as `test:coverage` (the shards run the suites with coverage, which the merge job checks), and its `turbo boundaries` too, so a check added to `npm run check` is not left out of CI.                                                                                                                                                                             |
| `pinned-actions`        | Every action and reusable workflow of another repository is used at a full commit, and every Docker image by its digest; a reference into this repository (`./…`) is pinned by the commit itself.                                                                                                                                                                                                                                                                                    |
| `saved-cache-keys`      | Every `key:` an `actions/cache/restore` step asks for is one some `actions/cache/save` step writes, and every `restore-keys:` line a prefix of one, since a restore nothing saves always misses without a message.                                                                                                                                                                                                                                                                   |
| `ci-caller-permissions` | Some job calls `ci.yml`, and every job that does grants every scope CI's jobs ask for, since a called workflow gets no more than its caller grants (a job without a `permissions:` block grants its workflow's).                                                                                                                                                                                                                                                                     |
| `glob-copies`           | The two places that repeat the root manifest's `workspaces` globs match them: the install action's cache steps (`.github/actions/install/action.yml`, restore and save) list `<glob>/node_modules` for each glob besides the root's own `node_modules`, and the root `fmt:root` and `fmt:root:check` scripts negate each glob's folder (`apps/*` is `'!apps/**'`). Negated globs are left out.                                                                                       |

The workflow checks read every workflow of `.github/workflows/` and test CI's behaviour as the runner would meet it, not a workflow's fields one by one; a release workflow's own steps have no test.

## Development

The root's `workspace:check` task runs the Checks over this repository (`npm run check` and CI run it); no suite does. Contributor notes are in [`AGENTS.md`](AGENTS.md).
