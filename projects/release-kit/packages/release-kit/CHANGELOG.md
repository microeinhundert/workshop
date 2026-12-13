# @microeinhundert/release-kit

## 0.4.0

### Minor Changes

- aaefa16: List workspace packages bundled into a target in `bundles`. The pull request check and release plan count changes to those packages and their runtime dependencies even when the build lists them as development dependencies.

### Patch Changes

- aaefa16: `release-kit check` reports invalid `follows` entries on the pull request, using the same rule as the release planner.
- dbcc727: The reusable workflow's jobs no longer restore or save npm's packages in the Actions cache on a self-hosted runner, where moving them can take longer than `npm ci`. GitHub-hosted jobs keep the cache. Run `npx release-kit workflow` after the update to write the new copy.
- 6c8a12a: A command line that fails to load (a chunk of the bundle a build left out) now prints which build to run and exits with 1, like every other failure of release-kit, instead of Node's unhandled-rejection stack trace.
- 07940b9: The reusable workflow is named `Reusable: release-kit` in the Actions sidebar, so it reads as what it is beside the workflows that call it. Run `npx release-kit workflow` after the update to write the new copy.

## 0.3.0

### Minor Changes

- 1efcc14: The reusable workflow takes a `runs-on` input: the runner of every job but publish and deploy, as JSON (`runs-on: '["self-hosted", "linux"]'`), GitHub-hosted where it is left out. Publish and deploy stay on a GitHub-hosted runner, since npm's trusted publishing and provenance accept no self-hosted one. Run `npx release-kit workflow` after the update to write the new copy.

### Patch Changes

- edd5304: A `release.config.ts` that does not finish loading within 5 seconds, or that throws while it is read, now fails the command with a fix instead of holding the job until its timeout or crashing it.
- 5826731: `release-kit status` now lists the settings it could not check (a token or network refused the read) apart from the drifted ones, naming each environment and secret it left out, and still says how each lane is approved where the environments cannot be read.

## 0.2.0

### Minor Changes

- 18a9ba2: `targets[].secrets.npmToken` is now read: the publish, release and deploy jobs take their npm token from the secret it names (`secrets: inherit` in the thin workflow passes it, and a job whose named secret is empty fails saying so); `NPM_TOKEN` where none is named. The release job lists the staged versions of every target with one token, so the configuration is refused when npm targets of a Project name different secrets (split them into Projects); the name must be a GitHub secret name. The `plan` job's matrices carry the name, and it sets a `release-secret` output. Run `release-kit workflow` to update the repository's copy of the workflow.
- b805de3: `release-kit workflow` writes the workflow the installed release-kit ships to `.github/workflows/release-kit.yml` where it is missing or differs. It reads and writes only files, so it needs no token and no configuration: after a dependency bot updates release-kit, run it on the bot's branch and push the copy. The fix that the jobs and `release-kit check` print for a stale copy now names it.
- a9af9ba: The reusable workflow ships in the package (`workflow/release-kit.yml`), and a repository calls its own copy, `uses: ./.github/workflows/release-kit.yml`, instead of release-kit's repository by commit, which a caller could not reach while that repository is private. `release-kit setup` writes the copy where it is missing or differs. Each job refuses to run under a workflow file other than the one the installed release-kit ships, and `release-kit check` fails a pull request whose copy is missing or differs. After updating release-kit, run `release-kit setup` and commit the new copy with the update.

### Patch Changes

- cf9b585: `release-pr` closes the release pull request still open from `changeset-release/<name>` once no pending changeset names a package of the Project, saying why in its body and naming it in the job summary, instead of leaving it open with versions no run will release.
- cf9b585: A version set in a manifest is no longer released while a pending changeset bumps its workspace. The plan holds it back with a notice, so that the release pull request versions the changesets and merging it releases the new version, instead of a release that ships changes its changesets leave pending for the next one. A version already staged or tagged is finished as before.
- 052b2ab: The approval section of `plan`, `status` and the run summaries no longer offers `release-kit deploy` to sign off a Pages site's lane, which that command refuses: it names a manual run of the release workflow. An npm lane's sign-off names both.

## 0.1.0

### Minor Changes

- The first release: `release-kit` releases a Project, the targets and lanes one `release.config.ts` declares, from GitHub Actions through its reusable workflow. It versions the Project's pending changesets in a release pull request of its own, verifies, builds and stages each npm version for a maintainer's two-factor approval (`release-kit approve`, `release-kit reject`), tags it and drafts its GitHub Release, and deploys it into its lanes by moving their dist-tags, correcting drift and promoting along `after` chains. It also releases GitHub Pages sites from their GitHub Release asset, starts follow-on releases, runs prerelease trains, checks every pull request for a missing changeset (`release-kit check`), and makes and reports the GitHub settings a Project's lanes need (`release-kit setup`, `release-kit status`).

### Patch Changes

- 98eeb6e: A release of a scoped npm package that was never published gets past planning: npmjs.org answers an anonymous read of its dist-tags with 401, which release-kit now reads as no dist-tags when the package itself is not on the registry.
- a8b6399: `setup`, `plan` and `status` read the secrets of a repository a person owns, where GitHub used to refuse them with a 422 because release-kit also listed an organization's secrets the repository has none of.
- a8b6399: `setup` creates the environments of lanes without reviewers in a private repository off GitHub Enterprise, where GitHub used to refuse them with a 422 about the required reviewers rule.
- 2c0f408: A release whose version npm already holds as staged gets past `Publish` and `release`: npm records a staged version's tarball, not its commit, so release-kit now counts it as this release's when its `shasum` is the tarball the run built, or, in a job without the build, when the release's tag is on the released commit. The reusable workflow's release job now reads `NPM_TOKEN` too, to list the staged versions.
