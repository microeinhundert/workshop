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
- **Observe**: `src/features/observe/`: `model/observed-state.ts` is the `ObservedState` Schema (the commit, the default branch and, per npm target, its tag, GitHub Releases, registry version and recorded rejection); `lib/observe-project.ts` reads it through the platform services.
- **Plan**: `src/features/plan/`: `model/release-plan.ts` holds `ReleasePlan` and the pure `planReleases(config, state, event)`; `lib/project-plan.ts` loads, observes and plans one Project. Planner tests are tables (`it.effect.each`) in `tests/features/plan/model/`.
- **Steps**: `src/features/steps/`: the closed `Step` union and each step's probe and action in `model/` and `lib/`.
- **Target kinds**: `src/features/kinds/`: the `TargetKind` interface in `model/`, one adapter per kind (`lib/npm-kind.ts`, `lib/pages-kind.ts`), looked up by `kind`.
- **Changesets**: `src/shared/api/changesets.ts`, the one module that imports `@changesets/*` (exact-pinned dependencies); the partition of `.changeset/` across Projects and its refusals are `src/features/plan/model/changeset-partition.ts` (pure) and `lib/partitioned-changesets.ts`.
- **Release pull requests**: `src/features/release-pull-request/`: the branch, title and body in `model/`, versioning the working tree in `lib/`.
- **Platform services**: `src/shared/api/<service>.ts`, one `Context.Service` each with its live implementation as `make` and its layer as `static readonly layer = Layer.effect(this, this.make)` (`Runner` and `Changesets` have theirs; `GitHub`, `Npm` and `Git` are ports with no live `make` or `layer` until #1285, used only through their fakes). `src/app/cli.ts` provides each service's `layer`, merged over `NodeServices.layer`; a test provides the service itself (`Effect.provideService(Runner, …)` or `Effect.provideServiceEffect(Runner, Runner.make)`), never the layer. Their failures sit in `src/shared/model/<service>-failures.ts` (see "How a command fails").
- **Fakes and the world**: `tests/helpers/`: one in-memory world (`fake-world.ts`) shared by every service's fake (`fake-github.ts`, `fake-npm.ts`, `fake-changesets.ts`, and `world-services.ts` for git and the runner, whose `inWorld` provides all five); a release is a scenario run through `release-scenario.ts`'s `workflowRun`, and a new fact of a platform goes into the world and the fake that reads or writes it. `tests/helpers/recorded-runner.ts` stays the Runner's double for the command's in-process tests.
- **CLI subcommands**: `src/app/cli/<name>-command.ts`, listed in `src/app/cli/release-kit-command.ts`; a command wires a `features/<slice>/lib/` function, takes `--config` (`config-flag.ts`) and prints nothing about its failures itself (see "How a command fails"). Its tests run the command tree in-process (`tests/app/cli/plan-command.test.ts`); what only the process shows (the exit code, standard error, the process ending) is tested by running the bin from the sources (`tests/app/cli.test.ts`).
- **The TLA+ model** of the step protocol sits beside the package, in this folder's [`tooling/models/`](tooling/models/README.md) (#1282); a change to how steps probe, write or retry is checked against it.

## How a command fails

The `effect` playbook's rule for command lines ("Node.js entry points"), as release-kit applies it:

- **Every failure a command can end with prints itself.** It is a branded `Schema.TaggedError` in a `<concern>-failures.ts` module with a `message` (what is wrong) and a `fix` (the step that clears it), and it exposes `override get [CliError.userMessage]() { return withFixLine(this); }` (`withFixLine` of kit-foundation), as `RunnerWriteFailed` (`src/shared/model/runner-failures.ts`) does. `Command.run` prints it once on standard error, the message then a `Fix:` line, and the process ends with 1.
- **Another package's failure is mapped at the boundary** into one of release-kit's: kit-foundation's configuration failures become `ReleaseConfigBroken` (`src/features/config/model/config-failures.ts`, its `reason` the original failure) in `loadReleaseConfig`; a `PlatformError` or a `SchemaError` is mapped with `Effect.mapError` into the slice's failure, never swallowed (`house/no-swallowed-file-system-error`, `exists` included).
- **Nothing prints a failure by hand.** No `Console.error` of a failure in a command or a slice, and no `Runtime.errorReported` set by hand. The one writer is `withFailureReport` (`src/app/cli/failure-report.ts`) in `src/app/cli.ts`: it writes a defect, or a failure without a user message, with `Cause.pretty` to standard error, since `runMain` runs with `disableErrorReporting: true` (its own report would go to standard output, where the plan's JSON goes). A test of a new failure asserts it reached standard error once. `withFailureReport` wraps the program inside `Effect.provide` (`effecttsgo/strict-effect-provide` wants the provide right before `runMain`), so a service's `make` reads only what cannot fail (an optional `Config`), and anything that can fail is read in the service's methods, where the command runs it.
- **The process ends once it has answered**, success included (`exitingTeardown(Runtime.defaultTeardown)`, `src/app/process-exit.ts`): a configuration module that keeps a timer would otherwise hold the job's step.

## Domain

- The terms are in [`GLOSSARY.md`](GLOSSARY.md). A release-kit **Project** is what one `release.config.ts` declares, not a project of this repository.
- The decisions are [`docs/adr/`](docs/adr/) (0020 to 0027).
