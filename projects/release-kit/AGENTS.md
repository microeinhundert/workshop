# release-kit: agent instructions

release-kit releases a Project's targets into its lanes from GitHub Actions, driven by one `release.config.ts` per Project ([`README.md`](README.md)); its design is spec #1280, built ticket by ticket under it. These instructions add to the root [`AGENTS.md`](../../AGENTS.md), which every project follows.

## Operating it

Operating release-kit in this repository (a changeset for a change to a released package, the release pull request, a failed run, a rollback, the hand-off for npm approval) follows the [`releasing`](.agents/skills/releasing/SKILL.md) skill in this folder's `.agents/` (with `.claude/skills` → `.agents/skills`); this file is for changing release-kit itself.

## Where the code is

- The package is [`packages/release-kit/`](packages/release-kit/README.md), `@microeinhundert/release-kit`: a bundled command line behind the committed stub `bin/release-kit.mjs`, and a library entry (`src/app/release-kit.ts`) that exports only `defineConfig` and the configuration types.
- It follows the repository's conventions ([`docs/conventions.md`](../../docs/conventions.md)) with the differences of "Differences from the conventions" below. Its layers are checked twice: `house/package-layout` (the preset's segments `model`, `lib`, `api` under `src/shared/` and `src/features/<slice>/`, adapters under `src/app/`, tests mirroring `src/`) and the hexagonal architecture lint, `release-kit/hexagonal-architecture` (`tooling/architecture.ts`: `model` is the domain, `lib` the application, `api` the outbound adapters, `app` the composition).
- The code names no project of this repository, and its fixtures use neutral names (`widgets`, `@acme/widgets`).

## Where new code goes

Code is sliced by feature under `src/features/<slice>/` (config, workspaces, observe, plan, check, steps, kinds, approval, attach, settings, status, release-pull-request), with the platform ports in `src/shared/api/` and the commands in `src/app/cli/<name>-command.ts`; ask CodeGraph for a slice's modules. What the layout does not say:

- **Configuration.** A new key goes into `src/features/config/model/release-config.ts` and into `defineConfig`'s types with it, carries a `description` annotation (the docs' configuration reference shows it), and its cross-key checks are pure, one message per problem (`model/config-references.ts`).
- **Names.** A module that serves one kind of target names the kind, npm included: `npm-`, `site-` for Pages and `files-` for the `files` kind (`release-file` is one file of it). A module without a kind in its name serves every kind. An adapter in `src/shared/api/` names its vendor and then the resource it reads or writes (`github-releases.ts`), never the occasion.
- **Planning is pure.** `planReleases(config, state, event)` reads the `ObservedState` and decides; planner tests are tables (`it.effect.each`) in `tests/features/plan/model/`. `SemVer.Order` never fails itself: observe and `approve` check every version they order first and fail `VersionMalformed`. `preJsonProblems` is shared with the pull request check.
- **Git reads.** The `Git` port's reads each take the repository's root. A file a revision does not hold reads as none, any other failed read fails, and `plan` turns a failed read into a notice rather than a failure.
- **Steps.** Every step probes before it writes; a Deployment's statuses are written in `lib/lane-deployment.ts` alone (the lint rule `release-kit/only-lane-deployment-writes-statuses` fails any other call of the port's `createDeploymentStatus` in `src/`): by `advance`, which adds a status only where `advances` (`features/observe/model/deployments.ts`, the table of status transitions) says it moves the Deployment (only an open one, new, `pending` or `in_progress`, moves, and a closed one, a recorded rejection included, keeps its status), and by `markRejected`, which adds a rejection's marker only where `rejects` of the same module allows it (an open Deployment or a plain failure, never a released or superseded one, which `recordRejection` refuses).
  - Both return the Deployment as the write leaves it, and a step that writes twice passes that on to its second write.
  - `finishApproval` goes on with the version's open Deployment or makes a new one where it has only closed ones, so a release it publishes has a Deployment that succeeded.
  - `moveLanes` runs after the versions made before are settled.
  - `Step` (`model/step.ts`) only names the four steps a planned release carries in the plan's JSON; the jobs own the order they run in.
  - A change to how steps probe, write, retry or take a concurrency group changes the TLA+ model with it ([`packages/release-kit/tooling/models/`](packages/release-kit/tooling/models/README.md), whose header names the files it models); the package's `npm run test:models` checks the design and asserts the failure of each broken variant, and CI runs it as the turbo task `test:models`.
- **Settings reads.** Every read of `lib/settings-check.ts` may be refused; refused ones are its `unread`, left out of the check, and `plan` reports one notice for them instead of a warning each.
- **Changesets.** `src/shared/api/changesets.ts` is the one module importing `@changesets/*` (exact-pinned dependencies).
- **Approval.** `approve` also moves the dist-tag back where the approved version is older than its lane's intended release. Refusals are `ApprovalRefused` (`deploy`: `PlanRefused`). Command tests run through `onMaintainersMachine`.
- **Release pull request.** Its scenario helper (`tests/helpers/release-pr-scenario.ts`) discards the job's checkout after the run.
- **CLI subcommands.** A command wires a `features/<slice>/lib/` function, takes `--config` (`config-flag.ts`; `check` takes none, since it runs over every configuration of the repository, and `workflow` none, since it writes the repository's copy; both take `--root`) and prints nothing about its failures itself ("How a command fails"). Its tests run the command tree in-process (`tests/app/cli/plan-command.test.ts`); what only the process shows (exit code, standard error, the process ending) is tested by running the bin from the sources (`tests/app/cli.test.ts`).
- **Reusable workflow.** The workflow is the package's `workflow/release-kit.yml`, which the repository keeps unchanged as `.github/workflows/release-kit.yml` (`release-kit workflow` and `release-kit setup` write it, `release-kit check` compares it).
  - Each `release-kit job <stage>` refuses a workflow file other than the shipped one (`workflow-file.ts`).
  - Every scenario runs the shipped workflow's jobs as GitHub Actions does (`workflowRunOn` of `tests/helpers/workflow-jobs.ts`): each job starts or is skipped as its `needs` and its `if` in the shipped file say of the plan job's outputs and of how the jobs before it ended (`startedBy` of `tests/helpers/shipped-jobs.ts`, which knows the status checks `!failure() && !cancelled()` and `!cancelled()` and dies on any other), hands its artifacts over under the names its upload and download steps give (`tests/helpers/run-artifacts.ts`), holds the token its `permissions` grant (`tests/helpers/job-token.ts`), runs inside the concurrency group the file names for it and runs every leg of its matrix though one failed, so a job that needs what the workflow does not give it fails the scenario. `workflowAttempts` of the same helper runs a run again, whole or its failed jobs alone.
  - The plan job's outputs are tested in-process (`tests/app/cli/job-command.test.ts`).
- **The docs' reference.** `tooling/reference/` prints the command tree and the configuration's JSON Schema through kit-foundation's `printJson`, which keeps standard output to the JSON (logs and failures go to standard error); the docs contribution ([`apps/docs/`](apps/docs/README.md)) generates its reference pages from it.
- **release-kit's own release.** Its Project is `packages/release-kit/release.config.ts`, its thin workflow `.github/workflows/release-kit-release.yml` ("Releasing release-kit"). Neither the configuration, the manifest nor a release workflow has a test of its own ([Tests](../../docs/conventions.md#tests)), and a test here names no other project (the boundary rule).
- **Platform services** (`GitHub`, `Npm`, `Git`, `Site`, `Archiver`, `BuildScripts`), their fakes, the retry budget and the world the scenarios run in: before adding or changing a port method, a fake or how a platform failure is retried, read [`docs/platform-services.md`](docs/platform-services.md).

## Differences from the conventions

- The bin (`src/app/bin.ts`) and its committed stand-in (`bin/release-kit.mjs`) are held to `PRE_EFFECT_MODULE_RULES`: they run on whatever Node starts them, before Effect loads.
- The library entry re-exports the configuration's surface (`house/no-re-export` exempts a package's entries, the modules of `src/app/` its `exports` map stands for).

## Gates and tests

- `lint` and `typecheck` read `release.config.ts`, which imports the package by its name and so reads its types from `dist/`: their `pre` scripts build where `dist/` is missing.
- `npm run build` (`vp pack`) bundles `dist/cli.mjs` and `dist/release-kit.mjs`. kit-foundation, git, effect-kit and workspaces are bundled; `effect`, `@effect/platform-node`, `@changesets/*` and `@manypkg/get-packages` stay dependencies, since apply-release-plan resolves the changelog module from its own folder, which a bundle would move.
- `npm run test:models` runs the model checks (`tests/**/*.model.test.ts`, `model-checks.config.ts`), which `npm run test` and `npm run test:coverage` leave out; it needs no bundle.
- `npm run test:coverage` is held to 90%. A block whose cases read the test console builds it per case (`buildPerTest: true` on its `layer(…)`).

## How the reusable workflow's jobs agree

Every job re-plans from fresh state and every step probes before it writes, so the jobs hand each other only the artifacts.

- Plan, release and deploy see draft GitHub Releases (listing them needs `contents: write`, `GitHub.releases`); build, files and publish do not. Without drafts a plan only adds releases and never drops one, and the extra ones are harmless: build makes a spare artifact, publish probes the registry first.
- An artifact is required only where something is published or released from it, so "Re-run failed jobs" (which keeps the plan job's outputs) ends as a fresh run does. The publish and release jobs find the npm artifact of every release they need one for before their first write, so a missing or mismatched one fails the job with nothing staged or tagged.
- A manual run's `reject` input is recorded by the deploy job of the rejected version's target and lane, which holds `deployments: write`: the plan job puts that target and lane into the deploy matrix (`jobMatrices`), since a run that only rejects releases nothing and starts no release job. That leg's summary says the rejection is recorded. The plan counts the version the input names as rejected already where the registry lacks it (`countingRejection`), so a version npm freed before it was tagged is not staged again by the run that records its rejection. A `files` target's version is given up by the same input alone (`recordFilesRejection`), before it is published.
- A `files` target's versions are built, tagged, drafted and published by the same jobs, but for the files whose `builder` names a runner: the `files` job builds those, a leg per target and runner (`files-legs.ts`), and publish starts only once every leg succeeded or the job was skipped. Release attaches what the draft lacks (`files-release.ts`), and the deploy leg of the target and lane publishes every version whose files are all attached (`files-settlement.ts`). Its Deployments carry `kind: 'files'`, and `laneDeployments` keeps them apart from an npm target's.
  - Beside an npm target the files go to the lane npm's version is staged into (`requireFilesLane`) and join its draft, which only their gate publishes (`publishDrafts` leaves a release with `withFiles`), once npm has published the version; npm's rejection closes the files' Deployment too (`closeFilesDeployments`). Beside a Pages target the release job passes the gate (`publishSitesWithFiles`), since the `pages` job needs a published release.
  - A version keeps the files, the tag and the lane its Deployment recorded, though the configuration may have lost the target since: such a version is finished from its Deployment beside another target of its workspace, and is otherwise only named in a notice (`removed-files.ts`). Whether a draft waits for files is therefore `filesFact`, never the configuration alone.
  - A file with `builder: 'person'` is in no job: the plan keeps it apart (`FileRelease.awaited`), the deploy leg ends green with the Deployment `pending`, and `release-kit attach` (`features/attach/`) uploads it from a person's machine and starts the workflow again.
  - `attach` uploads before it reads the Deployment, and the deploy leg makes the Deployment before it reads the draft and npm again, so one of them always sees the other: keep both orders.
- Each job writes its own part of the run's summary: plan the plan, release what it tagged and drafted, each deploy leg what it settled in its lane (`deploySummary`).
- Each publish leg attests only the `artifact.json` of the versions it staged.
- Build and release share one concurrency group per Project, as the step protocol's model requires of the release job ([`packages/release-kit/tooling/models/`](packages/release-kit/tooling/models/README.md)); publish and deploy have one per Project, target and lane, plan and release-pr one per Project. Every group has `queue: max`, since what a cancelled waiting job had to do no later run does for certain; jobs may start in another order than their runs, so a step settles an older version after a newer one without moving the lane or the latest badge back. The `files` legs are in no group: they write to their own run alone, and in one they would build one after the other.
- Verify dispatches the verify workflow on a temporary tag at the released commit (`release-kit/verify/<run id>`, deleted when the job ends), because the branch's tip may have moved on; a tag made with the job's token starts no workflow.
- Every command the workflow runs first compares the workflow file it runs (`RELEASE_KIT_WORKFLOW`) with the shipped one and fails `WorkflowSkew` at once on a difference (`src/app/cli/workflow-file.ts`); outside the workflow the variable is unset and nothing is compared.

## Releasing release-kit

release-kit releases itself through its own workflow: one npm target tagged `release-kit@<version>`, a `prod` lane (under `latest`) and a `next` lane (under `next`) for a prerelease train, both staged for a maintainer's two-factor approval. Its thin workflow passes `setup: npx turbo run build --filter=@microeinhundert/release-kit`, which builds the command line from the workspace before each job.

- **Versions.** A package's first release follows one recipe: its manifest starts at `0.0.0` with a `minor` changeset, so the release pull request makes it `0.1.0`. The planner releases a manifest's version as it finds it only while no pending changeset bumps its workspace. release-kit's own 0.1.0 was set by hand, with a hand-written `CHANGELOG.md` entry. A change to what the package does for its users adds a changeset naming `@microeinhundert/release-kit`; merging its release pull request (`changeset-release/release-kit`) is the release.
- **Credentials.** Until npm has a trusted publisher for the package, publish and deploy stage with the repository secret `NPM_TOKEN`; npm configures a trusted publisher only for a package it already holds, so a first version is always staged with the token. The trusted publisher names `release-kit-release.yml` with no environment and "Allow npm dist-tag" on, since the deploy job moves the lanes' dist-tags.
- Approving and the rest of the operation are in the [`releasing`](.agents/skills/releasing/SKILL.md) skill.

## How a command fails

The `effect` playbook's rule for command lines ("Node.js entry points"), as release-kit applies it:

- **Every failure a command can end with prints itself.** It is a branded `Schema.TaggedError` in a `<concern>-failures.ts` module with a `message` (what is wrong) and a `fix` (the step that clears it), and it exposes `override get [CliError.userMessage]() { return withFixLine(this); }` (`withFixLine` of kit-foundation), as `RunnerWriteFailed` (`src/shared/model/runner-failures.ts`) does. `Command.run` prints it once on standard error, the message then a `Fix:` line, and the process ends with 1.
- **Another package's failure is mapped at the boundary** into one of release-kit's: kit-foundation's configuration failures become `ReleaseConfigBroken` (`src/features/config/model/config-failures.ts`, its `reason` the original failure) in `loadReleaseConfig`; a `PlatformError` or a `SchemaError` is mapped with `Effect.mapError` into the slice's failure, never swallowed (`house/no-swallowed-file-system-error`, `exists` included).
- **Nothing prints a failure by hand.** No `Console.error` of a failure in a command or a slice, and no `Runtime.errorReported` set by hand.
  - The one writer is kit-foundation's `withFailureReport` in `src/app/cli.ts`: it writes a defect, or a failure without a user message, with `Cause.pretty` to standard error, since `runMain` runs with `disableErrorReporting: true` (its own report would go to standard output, where the plan's JSON goes).
  - A test of a new failure asserts it reached standard error once.
  - `withFailureReport` wraps the program inside `Effect.provide` (`effecttsgo/strict-effect-provide` wants the provide right before `runMain`), so the services' layer is built outside it: `withLayerFailureReport` writes the cause of a layer that could not be built. A service's `make` still reads only what cannot fail (an environment variable through `optionalVariable`, `src/shared/api/environment-variable.ts`, where the environment's `ConfigProvider` reads an empty one as unset), and anything that can fail is read in the service's methods, where the command runs it and its failure prints with its fix.
- **The process ends once it has answered**, success included (`exitingTeardown(Runtime.defaultTeardown, exitProcess)` of kit-foundation): a configuration module that keeps a timer would otherwise hold the job's step.

## Domain

- The terms are in [`GLOSSARY.md`](GLOSSARY.md). A release-kit **Project** is what one `release.config.ts` declares, not a project of this repository.
- The decisions are [`docs/adr/`](docs/adr/) (0020 to 0028 and 0043).
