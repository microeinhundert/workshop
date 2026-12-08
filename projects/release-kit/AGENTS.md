# release-kit: agent instructions

release-kit releases a Project's targets into its lanes from GitHub Actions, driven by one `release.config.ts` per Project ([`README.md`](README.md)); its design is spec #1280, built ticket by ticket under it. These instructions add to the root [`AGENTS.md`](../../AGENTS.md), which every project follows.

## Where the code is

- The package is [`packages/release-kit/`](packages/release-kit/README.md), `@microeinhundert/release-kit`: a bundled command line behind the committed stub `bin/release-kit.mjs`, and a library entry (`src/app/release-kit.ts`) that exports only `defineConfig` and the configuration types.
- It follows the repository's conventions ([`docs/conventions.md`](../../docs/conventions.md)) with the differences its README lists. Its layers are checked twice: `house/package-layout` (the preset's segments `model`, `lib`, `api` under `src/shared/` and `src/features/<slice>/`, adapters under `src/app/`, tests mirroring `src/`) and the hexagonal architecture lint, `release-kit/hexagonal-architecture` (`tooling/architecture.ts`: `model` is the domain, `lib` the application, `api` the outbound adapters, `app` the composition).
- The code names no project of this repository, and its fixtures use neutral names (`widgets`, `@acme/widgets`).

## Where new code goes

Read this before adding to the package; each later ticket of spec #1280 has its place.

- **Configuration**: `src/features/config/`. The schema is `model/release-config.ts` (a new key goes there and into `defineConfig`'s types with it), the checks across keys are `model/config-references.ts` (pure, one message per problem), loading is `api/config-module.ts` and `lib/config-loading.ts` over kit-foundation.
- **Workspaces**: `src/features/workspaces/`: reading manifests and the workspace globs (`api/workspace-manifests.ts`), resolving each target's workspace and checking an npm target's `repository.url` (`lib/target-workspaces.ts`). The workspace graph (dependencies, feeding workspaces) belongs here.
- **Observe**: `src/features/observe/`: `model/observed-state.ts` is the `ObservedState` Schema, empty until a ticket adds what it reads; the effect that reads it through the platform services goes in `lib/`.
- **Plan**: `src/features/plan/`: `model/release-plan.ts` holds `ReleasePlan` and the pure `planReleases(config, state)` (an `event` argument joins it with the lanes ticket); `lib/project-plan.ts` loads, observes and plans one Project. Planner tests are tables (`it.effect.each`) in `tests/features/plan/model/`.
- **Steps**: `src/features/steps/`: the closed `Step` union and each step's probe and action in `model/` and `lib/`.
- **Target kinds**: `src/features/kinds/`: the `TargetKind` interface in `model/`, one adapter per kind (`lib/npm-kind.ts`, `lib/pages-kind.ts`), looked up by `kind`.
- **Changesets**: `src/shared/api/changesets.ts`, the one module that imports `@changesets/*` (exact-pinned dependencies, not added yet).
- **Platform services**: `src/shared/api/<service>.ts`, one `Context.Service` each with its live implementation as `make` (`Runner` is the first: job outputs and summary; `GitHub`, `Npm`, `Git` and `Changesets` follow). Their failures sit in `src/shared/model/<service>-failures.ts` as branded `Schema.TaggedError` classes with a `fix`.
- **Fakes and the world**: `tests/helpers/`: one in-memory world shared by every service's fake; until it exists, `tests/helpers/recorded-runner.ts` is the Runner's test double.
- **CLI subcommands**: `src/app/cli/<name>-command.ts`, listed in `src/app/cli/release-kit-command.ts`; a command wires a `features/<slice>/lib/` function, takes `--config` (`config-flag.ts`) and writes its failure with `withFixReport` (`failure-report.ts`). Its tests run the command tree in-process (`tests/app/cli/plan-command.test.ts`).
- **The TLA+ model** of the step protocol sits beside the package, in this folder's [`tooling/models/`](tooling/models/README.md) (#1282); a change to how steps probe, write or retry is checked against it.

## Domain

- The terms are in [`GLOSSARY.md`](GLOSSARY.md). A release-kit **Project** is what one `release.config.ts` declares, not a project of this repository.
- The decisions are [`docs/adr/`](docs/adr/) (0020 to 0027).
