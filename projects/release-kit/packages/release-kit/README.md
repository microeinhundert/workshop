# @microeinhundert/release-kit

Releases a Project's targets into its lanes from GitHub Actions, driven by one `release.config.ts` per Project: a command line, `release-kit` (`src/app/cli.ts`, with its `effect/cli` subcommands in `src/app/cli/`), which runs from its bundled build behind the committed stub `bin/release-kit.mjs`, and a library entry (`src/app/release-kit.ts`) that exports only `defineConfig` and the configuration types. The design is spec #1280 and the project's decisions 0020 to 0027 ([`docs/adr/`](../../docs/adr/)); the terms are in its [`GLOSSARY.md`](../../GLOSSARY.md), and where new code goes is in the project's [`AGENTS.md`](../../AGENTS.md).

## Configuration

A Project's `release.config.ts` default-exports `defineConfig({ … })`:

```ts
import { defineConfig } from '@microeinhundert/release-kit';

export default defineConfig({
  lanes: {
    prod: { approval: true, source: 'release' },
    staging: { approval: false, source: { push: { branches: ['main'] } }, verify: true },
  },
  name: 'widgets',
  targets: [{ kind: 'npm', workspace: '@acme/widgets' }],
  verify: { workflow: 'ci.yml' },
});
```

Every subcommand takes its path with `--config`; there is no discovery. Node imports the file with its types stripped through `@microeinhundert/kit-foundation`'s `configModule`, the Schema in `src/features/config/model/release-config.ts` decodes it, refusing unknown keys, and `configProblems` checks the references between its keys (a lane's `after` chain, `verify` and `instance` only on the lane sources that take them, a target's `distTags` only for lanes it carries, the prerelease train's lane, a `release` lane that starts its own chain and that no npm target carries under `latest`, one target per workspace and kind). Each target's workspace is then resolved from the manifests the repository root's `workspaces` globs name, and an npm target's manifest must name the repository the run releases from (`GITHUB_REPOSITORY`) in `repository.url`, which trusted publishing and provenance need. Every failure prints its message and a `Fix:` line and exits with 1.

## Commands

- `release-kit plan --config <path>` loads the configuration, plans its releases and prints the plan as JSON; in a GitHub Actions job it also writes the plan to the job output `plan` and a summary to the job summary (the `Runner` service, `src/shared/api/runner.ts`). The planner observes nothing yet, so the plan is empty. Before it plans, it partitions the repository's shared `.changeset/` across every Project of the repository and fails, naming each problem, on a changeset spanning two Projects or naming a package no Project ships, a workspace in two Projects, two Projects of one name, or a dependent bump of the Project's changesets that leaves its targets. It also writes a notice (GitHub's `::notice::`, never a failure) naming each target whose feeding workspaces changed since its last release tag (the newest one reachable that its tag template matches) with no pending changeset covering it, so that a direct push to the default branch that ships nothing is noticed.
- `release-kit check --base <ref>` is the repository-wide pull request check. It takes no `--config`: from the working directory (or `--root <folder>`) it finds every `release.config.ts` of the repository and fails, naming each problem, on what `plan` refuses (a changeset spanning two Projects or naming a package none ships, a workspace in two Projects, two Projects of one name, a dependent bump across Projects) and on each target whose **feeding workspaces** the changes since `<ref>` (counted from where its history meets `HEAD`) touch with no pending changeset covering it. A target's feeding workspaces are its own and every workspace it ships with, transitively through `dependencies` and `peerDependencies` (never `devDependencies`), and for a target with `includeDependents` also every workspace depending on it and what those ship with. A changeset naming the target, or a target it `follows`, covers it, and so does an empty changeset. A target's `ignore` globs leave out files, matched against the path relative to the feeding workspace's folder (`tests/**`). What versioning writes is left out, judged by content, so that a release pull request passes while hand edits on its branch are still checked: a manifest whose only change is its `version` and its ranges of the repository's own workspaces, a changelog that only gained version sections, and anything under `.changeset/`. A repository without a `release.config.ts` passes.

## The pull request workflow

Pull requests otherwise run nothing in this repository. `.github/workflows/release-kit-check.yml` runs `release-kit check` on every pull request, from the pull request's own sources (built in the job, with the full history so the base is found), because a missing changeset or an ambiguous `.changeset/` is cheapest to fix before the merge: after it, the change either ships nothing or blocks the next release's plan. On this private repository a check cannot be required, so it advises.

## Changesets and release pull requests

- Changesets runs as a library, never as its repository-wide `changeset version`: `src/shared/api/changesets.ts` is the one module that imports the exact-pinned `@changesets/*` packages (and `@manypkg/get-packages`, whose workspaces they plan over). Its `Changesets` service reads the pending changesets, lists the bumps some of them make (dependents included) and applies them, then runs each versioned workspace's `version` npm script in its folder, refreshes the root's `package-lock.json` where there is one (`npm install --package-lock-only --ignore-scripts`, since Changesets writes the manifests but not the lockfile, and `npm ci` refuses one out of step) and reads each changelog entry back from its `CHANGELOG.md`. A `TypeError`, `ReferenceError` or `RangeError` thrown inside Changesets is a defect, reported with its stack; any other throw is `ChangesetsFailed`, with a fix. Private workspaces are versioned like any other (`privatePackages.version`, set in memory), and a prerelease train's tag comes from the configuration, never from `pre.json`: `plan` refuses a `.changeset/pre.json`, naming the `prerelease` field to use instead. In a train, the changesets it already consumed under `.changeset/pre/` are left out until the train ends, when they version at the stable version; a prerelease's dependent in another Project is refused, since a prerelease leaves every `^` range. The train's prereleases go to the lane of their pre tag, it makes no new stable release, and an npm target with no stable version on the registry is refused, since npm makes a package's first version `latest`. Changesets tells an npm repository's workspaces by its `package-lock.json`.
- The other Projects of the repository are the `release.config.ts` files at its root and in its workspace folders, beside the one `--config` names: a Project's configuration sits at the root of what it releases.
- A Project's release pull request consumes only the changesets whose packages all lie in its targets, and every empty changeset (`changeset add --empty`), which belongs to no Project and is deleted by the next release pull request of any. It is opened on `changeset-release/<name>`, titled `Release <name>: <package> <version>, …` (`Release <name> (<tag>): …` in a prerelease train) and described by each release's changelog entry (`src/features/release-pull-request/`). The `release-pr` stage pushes the versioned working tree as that branch, rewritten from the commit checked out on every run, then updates the pull request open from it or opens one into the default branch; its number is the job's `pull-request` output. Each write repeats safely, so a rerun after a cut-off ends where an uncut run ends. The `release-pr` command joins the command tree once Git and GitHub have live layers.

## Testing

- `npm run test` (or `npm run test:coverage`, held to 90%) runs the suites with `@effect/vitest`; `npm run typecheck` is one `effect-tsgo tsc -p tsconfig.json` of this package; `npm run lint` runs the house preset with the `release-kit/hexagonal-architecture` rule.
- The `Changesets` service and the release pull request's versioning are tested over committed temporary git repositories (`tests/helpers/changesets-repository.ts`, `tests/helpers/two-projects.ts`); the changeset partition and every refusal as tables.
- The check is tested over committed temporary git repositories with a pull request's commit on a branch (`tests/helpers/checked-repository.ts`); the workspace graph, what versioning writes and the coverage of feeding changes as tables.
- Configuration loading and workspace resolution are tested over temporary repositories (`@microeinhundert/test-kit`'s `temporaryDirectory`); configuration checks and the planner as tables (configuration × observed state × event); the command in-process through `Command.runWith`, with the `it.effect` test console and `tests/helpers/recorded-runner.ts` as the runner.
- Releases are tested as scenarios over one in-memory world (`tests/helpers/fake-world.ts`) that the fakes of GitHub, npm, git, Changesets and the runner share (`fake-github.ts`, `fake-npm.ts`, `fake-changesets.ts`, `world-services.ts`, whose `inWorld` provides all five; the fake Changesets bumps the world's workspaces without dependents and runs no `version` script; the fake git pushes the world's checkout as a branch, and the fake GitHub holds pull requests). `release-pr-scenario.ts`'s `releasePrRun` runs the `release-pr` stage as one job and discards the job's checkout after it, as GitHub Actions does. `release-scenario.ts`'s `workflowRun` runs the build stage, then the release stage inside the world's concurrency group, as one job of the reusable workflow. Every read and write of the world's platform facts (`readWorld` and `writeWorld`: GitHub, the registry, Changesets) yields first, so concurrent runs interleave there; `pack` and the runner's reports do not. Every write is atomic and counted, and `cutOffAfter(world, n)` stops the next run right after its write `n`: the run is a fiber of its own (`runExit`), interrupted from outside, so no cause handler in it carries the run past the cut. A race between a step's probe and its write is staged with `stale-reads.ts`'s `staleOnce`, a read that misses the fact the first time.
- A block whose cases read the test console builds it per case (`buildPerTest: true` on its `layer(…)`), as the `effect` playbook says.
- `npm run build` (`vp pack`) bundles `dist/cli.mjs` and `dist/release-kit.mjs` with their declarations; `@microeinhundert/kit-foundation` and `@microeinhundert/effect-kit` are bundled, `effect`, `@effect/platform-node`, `@changesets/*` and `@manypkg/get-packages` stay dependencies (apply-release-plan resolves the changelog module from its own folder, which a bundle would move).

## Differences from the conventions

- The bin (`src/app/bin.ts`) and its committed stand-in (`bin/release-kit.mjs`) are held to `PRE_EFFECT_MODULE_RULES`: they run on whatever Node starts them, before Effect loads.
- The library entry re-exports the configuration's surface (`house/no-re-export` off for `src/app/release-kit.ts`).

## License

[MIT](LICENSE). The package on npm carries the same license; the rest of this repository is not covered by it.
