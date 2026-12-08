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
- `release-kit check --base <ref>` is the repository-wide pull request check. It takes no `--config`: from the working directory (or `--root <folder>`) it finds every `release.config.ts` of the repository and fails, naming each problem, on what `plan` refuses (Changesets' own pre mode, `.changeset/pre.json`, naming the `prerelease` field to use instead, a changeset spanning two Projects or naming a package none ships, a workspace in two Projects, two Projects of one name, a dependent bump across Projects) and on each target whose **feeding workspaces** the changes since `<ref>` (counted from where its history meets `HEAD`) touch with no pending changeset covering it. A target's feeding workspaces are its own and every workspace it ships with, transitively through `dependencies` and `peerDependencies` (never `devDependencies`), and for a target with `includeDependents` also every workspace depending on it and what those ship with. A changeset naming the target, or a target it `follows`, covers it, and so does an empty changeset. A target's `ignore` globs leave out files, matched against the path relative to the feeding workspace's folder (`tests/**`). What versioning writes is left out, judged by content, so that a release pull request passes while hand edits on its branch are still checked: a manifest whose only change is its `version` and its ranges of the repository's own workspaces, a changelog that only gained version sections, and anything under `.changeset/`. A repository without a `release.config.ts` passes.

## The release workflow

A repository releases a Project from a thin workflow of its own that calls the reusable `.github/workflows/release-kit.yml` on a push and on a manual run, with the path of the Project's `release.config.ts`:

```yaml
on:
  push:
    branches: [main]
  workflow_dispatch:
    inputs:
      target: { type: string, default: '' }
      version: { type: string, default: '' }
      lane: { type: string, default: '' }
      reject: { type: string, default: '' }
      dry-run: { type: boolean, default: false }
permissions:
  actions: write
  attestations: write
  contents: write
  deployments: write
  id-token: write
  pages: write
  pull-requests: write
jobs:
  release:
    uses: <owner>/<repository>/.github/workflows/release-kit.yml@<ref>
    with:
      config: release.config.ts
      target: ${{ inputs.target }}
      version: ${{ inputs.version }}
      lane: ${{ inputs.lane }}
      reject: ${{ inputs.reject }}
      dry-run: ${{ inputs.dry-run || false }}
    secrets: inherit
```

The thin workflow's `permissions` are the ceiling; the reusable workflow sets `{}` and each job asks for its own: plan holds `contents: write` only to list draft GitHub Releases and writes nothing, build reads, release-pr pushes its branch and pull request, verify starts the verify workflow, release tags and drafts, only publish and deploy get the OIDC token (trusted publishing, attestations) and the `NPM_TOKEN` secret, and only the pages job writes to GitHub Pages (`pages: write`, with its OIDC token; build only reads the Pages address with `pages: read`). Its jobs are `release-kit job <stage>`, each re-planning its own slice from fresh state:

- `release-kit job plan --config <path>` checks the Project as `plan` does, reads the event that started the run (`GITHUB_EVENT_NAME`, `GITHUB_REF_NAME`, and a manual run's inputs as `RELEASE_KIT_TARGET`, `RELEASE_KIT_VERSION`, `RELEASE_KIT_LANE`, `RELEASE_KIT_REJECT` and `RELEASE_KIT_DRY_RUN`), observes and plans it, and sets the outputs `plan`, `publish`, `deploy` and `pages` (matrices of `{target, lane}`, empty where that job has nothing to do), `releases` (an npm release or a Pages site to build), `dry-run` and `verify`. A manual run's inputs are decoded before anything acts: a malformed one fails naming the input and its form, `target`, `version` and `lane` go together as one deployment, and `reject` stands alone.
- `release-kit job build --config <path> --out <folder>` builds each planned release's tarball once and writes it with its `artifact.json` (target, version, commit, `sha256:` digest of the tarball) into a folder of its own, and each Pages site it releases (a dry run included, which builds and uploads nothing else); the workflow uploads them.
- `release-kit job publish --config <path> --artifacts <folder> [--target <package>] [--lane <lane>]` publishes the releases of its matrix entry from the downloaded artifacts, refusing an artifact whose digest does not match its tarball or that was built from another commit; a dry run rehearses with `npm publish --dry-run`. It sets the job output `attest` to the `artifact.json` of each version it staged, which the workflow attests, writing a notice where the repository's plan has no attestations (a private repository outside GitHub Enterprise Cloud).
- `release-kit job release --config <path> --artifacts <folder>` tags each published release, drafts its GitHub Release and writes the run's summary; `release-kit job deploy --config <path> [--target <package>] [--lane <lane>]` records the lane Deployments, settles the versions made before and moves the lanes. A dry run of either writes a notice and nothing else.
- `release-kit job site --config <path> --out <folder> [--target <package>] [--lane <lane>]` and `release-kit job site-deployed` are the pages job of a Pages target's lane (see "Pages sites"): the first sets the output `deploy` to `true` once it unpacked a site into the folder, which starts `actions/upload-pages-artifact` and `actions/deploy-pages`, and the second marks the lane's Deployment successful afterwards.
- An npm target's `readme` replaces the workspace's `README.md` while its tarball is packed, so the package ships the README written for npm; the workspace's own is restored afterwards.

**How the jobs agree.** Every job re-plans, and every step probes before it writes, so the jobs need not hand each other more than the artifacts:

- Plan, release and deploy see draft GitHub Releases, whose listing needs `contents: write` (`GitHub.releases`): the versions awaiting approval, approved, superseded and rejected depend on them, and with them the deploy matrix.
- Build and publish read only (`contents: read`) and see no drafts. Without them a plan only adds releases (a drafted version whose tarball hangs on its draft looks unfinished) and never drops one, and the extra ones are harmless: build makes a spare artifact, and publish probes the registry first, asking for an artifact only for a version the registry lacks. The split-jobs scenarios run build and publish blind to drafts and end as one job does (`tests/features/steps/lib/stage-jobs.test.ts`).
- An artifact is required only where something is published or released from it: a publish leg whose version the registry holds, and a release whose version npm freed on a rejection (whose drafts it deletes), need none. So "Re-run failed jobs", which keeps the plan job's outputs while every job re-plans, ends as a fresh run does, a leg with nothing to do succeeds quietly, and a build whose own plan releases nothing uploads nothing.
- Each publish leg attests only the `artifact.json` of the versions it staged (its `attest` output), never another target's.
- Build and release share one concurrency group per Project, as the step protocol's model requires of the release stage (`tooling/models/`), so two runs never tag and draft at once.

Verify reuses a successful run of the configuration's `verify.workflow` for the commit, waits for one still running, and otherwise starts one with `workflow_dispatch` (which the verify workflow must take) and waits for it. Publish and deploy run in one concurrency group per Project × target × lane, plan and release-pr in one per Project, build and release in another per Project.

**Versions.** The `uses:` ref names the reusable workflow and the repository's `@microeinhundert/release-kit` dependency names the command line, so the two can name different releases. The workflow does not stamp its version into the file: each job reads release-kit's version from the package's manifest at the workflow's own commit (`job.workflow_repository` and `job.workflow_sha`) and passes it as `RELEASE_KIT_WORKFLOW_VERSION`, and every command the workflow runs fails at once when it names another version than the command line's, naming both and the line to update. This departs from #1286's plan of a version stamped by the `version` script: reading the manifest at the workflow's ref needs no step that keeps a copy in step.

## The pull request workflow

Pull requests otherwise run nothing in this repository. `.github/workflows/release-kit-check.yml` runs `release-kit check` on every pull request, from the pull request's own sources (built in the job, with the full history so the base is found), because a missing changeset or an ambiguous `.changeset/` is cheapest to fix before the merge: after it, the change either ships nothing or blocks the next release's plan. On this private repository a check cannot be required, so it advises.

## Changesets and release pull requests

- Changesets runs as a library, never as its repository-wide `changeset version`: `src/shared/api/changesets.ts` is the one module that imports the exact-pinned `@changesets/*` packages (and `@manypkg/get-packages`, whose workspaces they plan over). Its `Changesets` service reads the pending changesets, lists the bumps some of them make (dependents included) and applies them, then runs each versioned workspace's `version` npm script in its folder, refreshes the root's `package-lock.json` where there is one (`npm install --package-lock-only --ignore-scripts`, since Changesets writes the manifests but not the lockfile, and `npm ci` refuses one out of step) and reads each changelog entry back from its `CHANGELOG.md`. A `TypeError`, `ReferenceError` or `RangeError` thrown inside Changesets is a defect, reported with its stack; any other throw is `ChangesetsFailed`, with a fix. Private workspaces are versioned like any other (`privatePackages.version`, set in memory), and a prerelease train's tag comes from the configuration, never from `pre.json`: `plan` refuses a `.changeset/pre.json`, naming the `prerelease` field to use instead. In a train, the changesets it already consumed under `.changeset/pre/` are left out until the train ends, when they version at the stable version; a prerelease's dependent in another Project is refused, since a prerelease leaves every `^` range. The train's prereleases go to the lane of their pre tag, it makes no new stable release, and an npm target with no stable version on the registry is refused, since npm makes a package's first version `latest`. Changesets tells an npm repository's workspaces by its `package-lock.json`.
- The other Projects of the repository are the `release.config.ts` files at its root and in its workspace folders, beside the one `--config` names: a Project's configuration sits at the root of what it releases.
- A Project's release pull request consumes only the changesets whose packages all lie in its targets, and every empty changeset (`changeset add --empty`), which belongs to no Project and is deleted by the next release pull request of any. It is opened on `changeset-release/<name>`, titled `Release <name>: <package> <version>, …` (`Release <name> (<tag>): …` in a prerelease train) and described by each release's changelog entry (`src/features/release-pull-request/`). The `release-pr` stage pushes the versioned working tree as that branch, rewritten from the commit checked out on every run, then updates the pull request open from it or opens one into the default branch; its number is the job's `pull-request` output. Each write repeats safely, so a rerun after a cut-off ends where an uncut run ends. The `release-pr` command joins the command tree once Git and GitHub have live layers.

## Approval and rejection

- Each staging of an npm version into a lane is recorded as a GitHub Deployment to `<name>/<lane>` on the version's tag, its payload naming the target, the version, the run that staged it and the npm handle (`src/features/steps/lib/deploy-step.ts`). It stays `pending` while npm holds the version staged; the first run that sees the version published on npm marks it `in_progress`, publishes the draft GitHub Release (`make_latest` true only where `github.latest` is set and the version is no prerelease, the prerelease flag on a prerelease) and marks it `success`. A newer version never waits for an older one awaiting approval, and every run's summary lists the versions awaiting approval with the commands that approve and reject them.
- `release-kit approve --config <path> <package>@<version>`, run in a checkout of the repository with the maintainer's npm login and `gh` signed in (release-kit takes the repository from the checkout's `origin` and the token from `gh auth token`, unless `GITHUB_REPOSITORY` and `GITHUB_TOKEN` are set), approves the version's staged publish on npm (its stage id from `npm stage list`; npm asks for the maintainer's 2FA in their terminal) and starts the release workflow whose run staged it on the default branch. `release-kit reject` rejects the staging, records the rejection as a `failure` status on the version's Deployment and deletes its draft GitHub Release; the tag stays, and a version with a recorded rejection, or tagged while npm lacks it, is never staged again. A rejection is read from any status of the Deployment, and every run deletes a draft left on a rejected version (`src/features/approval/`).
- A manual run's `reject` input (`<package>@<version>`) records a rejection made on npmjs.com before the run plans; it is refused for a version npm still holds, staged or published.

## Lanes on npm

- Which lanes an event starts decides what a run does: a push to the default branch starts the `release` lanes and any `push` lane naming the branch, a pull request the `pull_request` lanes (which npm and Pages decline unless a target's `lanes` names one), a manual run its `dispatch` lanes and, on the default branch, the `release` lanes. An event no lane accepts is refused before anything is planned (`PlanRefused`). A stable version goes to the release lane that starts a chain and is carried under `latest`, else the only such lane; with several and none under `latest` the plan says so and stages nothing.
- A lane's **intended release** is the version of its newest Deployment with a `success` anywhere in its statuses (`src/features/plan/model/lane-history.ts`); versions compare by `SemVer.Order` of `effect` (`version-order.ts`), and a run fails `VersionMalformed` where a version it reads (a manifest's, the registry's, a dist-tag's or a lane Deployment's) is no semver version, rather than ordering it somewhere; so does `approve`, before approving anything, where the lane's intended release it compares with is malformed. Every plan, whatever the event, corrects each lane's **drift**: where the dist-tag carrying the lane points elsewhere, or nowhere, it is moved back to the intended release (`npm dist-tag add`) and the summary's Drift section says so. A lane with no intended release, or whose intended version left the registry, is only reported, since release-kit never guesses; so is a lane whose dist-tag points at a version with an `in_progress` Deployment there (a deployment cut off after it moved the dist-tag), which the rerun of the run that started it finishes.
- Every plan also promotes along `after` chains (`lane-promotions.ts`): the previous lane's intended release, when it is newer, published and not finished in the lane, is deployed in the run into a lane without approval, or awaits a sign-off into a lane with approval: a `pending` Deployment naming the manual run (`target`, `version`, `lane`) that gives it, listed in every run's summary until then.
- A manual run with `target`, `version` and `lane`, or `release-kit deploy --config <path> --lane <lane> <package>@<version>` from a maintainer's machine, deploys a published release to a lane by moving its dist-tag (`deploy-request.ts` checks it; `src/features/steps/lib/lane-step.ts` makes it): a rollback or a sign-off. It records a Deployment of its own (`success` once the dist-tag moved, `failure` with the reason where the move failed, which a later run deploys afresh) and changes no GitHub Release, latest badge or deprecation; it is refused for an undeclared or snapshot lane, a target that does not carry the lane, an unpublished version, a version the lane rejected, or one never current on the lane it follows.
- A version approved on npm after a newer one became its lane's intended release is superseded: its draft GitHub Release is published without the latest badge and its Deployment marked `inactive`, and the dist-tag npm moved is moved back. `release-kit approve` moves it back at once.

## Pages sites

- A Pages target (`kind: 'pages'`, `src/features/kinds/lib/pages-kind.ts`) releases a static site: the build job runs its turbo task (`buildTask`, `build` by default) for the workspace with `PAGES_BASE_PATH` set to the path GitHub Pages serves the repository under (read from its Pages settings, `/widgets` for `https://acme.github.io/widgets/`), then packs `outputDirectory` into `<package>-<version>-site.tar.gz`. The release job tags the commit and publishes one GitHub Release with the changelog entry and that tarball attached, at once, since Pages has no platform approval to wait for (`make_latest` as for npm).
- A deployment never rebuilds: the pages job downloads the tarball from the version's published GitHub Release and deploys it, so a rollback (a manual run with `target`, `version` and `lane`) serves exactly what was released. A version whose release carries no site build, such as one released before release-kit built Pages sites, is refused (`SiteAssetMissing`). The lane's Deployment (`<name>/<lane>`, its payload's handle `<tag>/<asset>`) is `in_progress` while GitHub Pages deploys and `success` after, which makes the version the lane's intended release; a lane with approval awaits its sign-off as an npm lane does.
- A Pages target declines `push` and `pull_request` lanes, which a snapshot would feed and a site build has none of, and carries exactly one lane, since GitHub Pages serves one site per repository: a configuration with a Pages target on several lanes names the one to keep. A dry run builds the site and deploys nothing.

## Settings and status

- `release-kit setup --config <path>`, run by a repository admin with their token (`gh auth token`, or `GITHUB_TOKEN`), makes the GitHub settings the Project's lanes need and repeats safely: a second run changes nothing. It creates or updates the environment `<name>/<lane>` of every lane but the `pull_request` ones: a `release` lane accepts only the default branch and the tag pattern of each target carrying it, a `push` lane only its branches, a `dispatch` lane any ref. A lane with approval gets the environment's required reviewers where they decide its approval (a Pages target's lane, on a public repository, which off GitHub Enterprise is where environments can have them), adding the admin where it has none. It never removes an environment's reviewers, and leaves its wait timer and self-review rule as they are. It turns on immutable releases, deletes each lane-instance environment (`<name>/pr-<number>`) with no active Deployment, and names each secret the Project needs that the repository lacks (an npm target's `secrets.npmToken`, `NPM_TOKEN` by default) without ever writing one (`src/features/settings/`).
- `release-kit status --config <path>` runs on a maintainer's machine with a read-only token and writes nothing. It lists each lane of each target with its intended release, its current release (where its dist-tag points) and the versions awaiting approval, says how each lane is approved (none, npm's two-factor approval of the staged publish, a manual run's sign-off, or the environment's required reviewers), and lists each setting that drifted from what `setup` makes (`src/features/status/`).
- `plan` and `job plan` add the same approval section to the job summary and write a warning (GitHub's `::warning::`, never a failure) for each setting that drifted; a setting the token may not read, such as the secrets with the workflow token, gives a warning saying so instead.

## Testing

- `npm run test` (or `npm run test:coverage`, held to 90%) runs the suites with `@effect/vitest`; `npm run typecheck` is one `effect-tsgo tsc -p tsconfig.json` of this package; `npm run lint` runs the house preset with the `release-kit/hexagonal-architecture` rule.
- The `Changesets` service and the release pull request's versioning are tested over committed temporary git repositories (`tests/helpers/changesets-repository.ts`, `tests/helpers/two-projects.ts`); the changeset partition and every refusal as tables.
- The check and `plan`'s notices are tested as scenarios over the in-memory world: the pull request's files in a temporary folder, read by the live Changesets service, and its history (the base and the pull request's commit, each with its files, and the release tags) in the world, read by the fake git (`tests/helpers/checked-repository.ts`); git's history reads are tested over temporary git repositories and, with `head` and `tagsSince`, held to one contract with the fake (`tests/helpers/platform-contracts.ts`, `tests/shared/api/git.contract.test.ts`); the workspace graph, what versioning writes and the coverage of feeding changes as tables.
- Configuration loading and workspace resolution are tested over temporary repositories (`@microeinhundert/test-kit`'s `temporaryDirectory`); configuration checks and the planner as tables (configuration × observed state × event); the command in-process through `Command.runWith`, with the `it.effect` test console and `tests/helpers/recorded-runner.ts` as the runner.
- Releases are tested as scenarios over one in-memory world (`tests/helpers/fake-world.ts`) that the fakes of GitHub, npm, git, Changesets and the runner share (`fake-github.ts`, `fake-npm.ts`, `fake-changesets.ts`, `fake-git.ts`, `world-services.ts`, whose `inWorld` provides all five; the fake Changesets bumps the world's workspaces without dependents and runs no `version` script; the fake git pushes the world's checkout as a branch, and the fake GitHub holds pull requests). `release-pr-scenario.ts`'s `releasePrRun` runs the `release-pr` stage as one job and discards the job's checkout after it, as GitHub Actions does. `release-scenario.ts`'s `workflowRun` runs the build stage, then the release stage inside the world's concurrency group, as one job of the reusable workflow. Every read and write of the world's platform facts (`readWorld` and `writeWorld`: GitHub, the registry, Changesets) yields first, so concurrent runs interleave there; `pack` and the runner's reports do not. Every write is atomic and counted, and `cutOffAfter(world, n)` stops the next run right after its write `n`: the run is a fiber of its own (`runExit`), interrupted from outside, so no cause handler in it carries the run past the cut. A race between a step's probe and its write is staged with `stale-reads.ts`'s `staleOnce`, a read that misses the fact the first time.
- The live platform services are tested over a scripted `fetch` (`tests/helpers/scripted-github.ts`, `github-answering.ts`) and a scripted process spawner (`scripted-processes.ts`, `scripted-npm.ts`), with the test clock moved past every retry (`elapsed-retries.ts`). One reads contract per service (`tests/helpers/platform-contracts.ts`) runs against the fake, against the live service over scripted HTTP, and, with `RELEASE_KIT_LIVE_CONTRACTS=1`, against the live service itself: GitHub reads the repository `GITHUB_REPOSITORY` names (with `GITHUB_TOKEN` where it is private), npm reads the public registry. The live contracts only read, and skip themselves where the probe read is not answered (no network, a proxy, no credentials).
- A block whose cases read the test console builds it per case (`buildPerTest: true` on its `layer(…)`), as the `effect` playbook says.
- `npm run build` (`vp pack`) bundles `dist/cli.mjs` and `dist/release-kit.mjs` with their declarations; `@microeinhundert/kit-foundation` and `@microeinhundert/effect-kit` are bundled, `effect`, `@effect/platform-node`, `@changesets/*` and `@manypkg/get-packages` stay dependencies (apply-release-plan resolves the changelog module from its own folder, which a bundle would move).

## Differences from the conventions

- The bin (`src/app/bin.ts`) and its committed stand-in (`bin/release-kit.mjs`) are held to `PRE_EFFECT_MODULE_RULES`: they run on whatever Node starts them, before Effect loads.
- The library entry re-exports the configuration's surface (`house/no-re-export` off for `src/app/release-kit.ts`).

## License

[MIT](LICENSE). The package on npm carries the same license; the rest of this repository is not covered by it.
