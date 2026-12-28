# release-kit: agent instructions

release-kit releases a Project's targets into its lanes from GitHub Actions, driven by one `release.config.ts` per Project ([`README.md`](README.md)); its design is spec #1280, built ticket by ticket under it. These instructions add to the root [`AGENTS.md`](../../AGENTS.md), which every project follows.

## Operating it

Operating release-kit in this repository (a changeset for a change to a released package, the release pull request, a failed run, a rollback, the hand-off for npm approval) follows the [`releasing`](.agents/skills/releasing/SKILL.md) skill in this folder's `.agents/` (with `.claude/skills` → `.agents/skills`); this file is for changing release-kit itself.

## Where the code is

- The package is [`packages/release-kit/`](packages/release-kit/README.md), `@microeinhundert/release-kit`: a bundled command line behind the committed stub `bin/release-kit.mjs`, and a library entry (`src/app/release-kit.ts`) that exports only `defineConfig` and the configuration types.
- It follows the repository's conventions ([`docs/conventions.md`](../../docs/conventions.md)) with the differences of "Differences from the conventions" below. Its layers are checked twice: `house/package-layout` (the preset's segments `model`, `lib`, `api` under `src/shared/` and `src/features/<slice>/`, adapters under `src/app/`, tests mirroring `src/`) and the hexagonal architecture lint, `release-kit/hexagonal-architecture` (`tooling/architecture.ts`: `model` is the domain, `lib` the application, `api` the outbound adapters, `app` the composition).
- The code names no project of this repository, and its fixtures use neutral names (`widgets`, `@acme/widgets`).

## Differences from the conventions

- The bin (`src/app/bin.ts`) and its committed stand-in (`bin/release-kit.mjs`) are held to `PRE_EFFECT_MODULE_RULES`: they run on whatever Node starts them, before Effect loads.
- The library entry re-exports the configuration's surface (`house/no-re-export` exempts a package's entries, the modules of `src/app/` its `exports` map stands for).

## Gates and tests

- `lint` and `typecheck` read `release.config.ts`, which imports the package by its name and so reads its types from `dist/`: their `pre` scripts build where `dist/` is missing.
- `npm run build` (`vp pack`) bundles `dist/cli.mjs` and `dist/release-kit.mjs`. kit-foundation, git, effect-kit and workspaces are bundled; `effect`, `@effect/platform-node`, `@changesets/*` and `@manypkg/get-packages` stay dependencies, since apply-release-plan resolves the changelog module from its own folder, which a bundle would move.
- `npm run test:models` runs the model checks (`tests/**/*.model.test.ts`, `model-checks.config.ts`), which `npm run test` and `npm run test:coverage` leave out; it needs no bundle.
- `npm run test:coverage` is held to 90%. A block whose cases read the test console builds it per case (`buildPerTest: true` on its `layer(…)`).

## Domain

- The terms are in [`GLOSSARY.md`](GLOSSARY.md). A release-kit **Project** is what one `release.config.ts` declares, not a project of this repository.
- The decisions are [`docs/adr/`](docs/adr) (0020 to 0028, 0043 and 0046).

## Read before you act

Each topic has one file, which holds its rules in full. Read it before the first step it covers, a subagent included.

- **Adding or moving code**: [Where new code goes](docs/agents/where-new-code-goes.md), the rules of each slice: configuration, planning, steps, settings, approval, commands and the shipped workflow.
- **A change to a job, a step, an artifact or a concurrency group**: [How the reusable workflow's jobs agree](docs/agents/reusable-workflow.md), and the model that changes with it.
- **A new failure, or a command's output or exit**: [How a command fails](docs/agents/command-failures.md).
- **A port, a fake or a retry**: [Platform services](docs/platform-services.md).
- **A changeset for release-kit, or its own release**: [Releasing release-kit](docs/agents/releasing-release-kit.md).
