# @microeinhundert/release-kit

## 0.5.0

### Minor Changes

- 402e678: A Pages target's site is built by a script of its `package.json`, run with `npm run` in the workspace's folder, so any repository can release one: `buildScript` names it, and `build` is the default. `buildTask` is gone, and a configuration that still names it is refused. If your site's build needs other workspaces built first, name a script in `buildScript` that builds them too.
- 9420a3b: Release pull requests, and the commit on their branch, are titled as Conventional Commits, such as `chore(release): widgets: @acme/widgets 1.4.0`, so they pass a repository's check of commit messages or titles. A release pull request already open takes the new title at the next run. Change anything of yours that matches the old title, which began with `Release`.
- 53f4aa0: `release-kit check` passes a pull request that only raises versions of dependencies a `package.json` already names, or of actions a workflow already uses, without a changeset, so most pull requests of Dependabot need no work. The update ships with the package's next release, and a release run's notice names it until then. To release a security fix at once, add a changeset by hand.
- 5afc492: A new target kind, `files`, attaches files to a version's GitHub Release: one file as it is, or files and folders packed into a `.tar.gz`. The release workflow builds them in its build job or, with `builder: { runsOn }`, in a job on a macOS or Linux runner you name. A file only a person's machine can build (`builder: 'person'`) is attached with the new command `release-kit attach`, and the release stays a draft until every file is there. A `files` target stands alone or beside an npm or a Pages target of its workspace, and `release-kit status` says what each unfinished version still waits for.

  The reusable workflow changes with it: a `files` job builds the files that name a runner, `build-setup` runs in every job that builds, the new `build-timeout` input sets how many minutes each of them may take (60 where left out), and the `reject` input also gives up a version of files. Run `npx release-kit workflow` after the update to write the new copy and commit it; every release run fails until the copy matches.

### Patch Changes

- 0a2fd57: When `"type": "commonjs"` in a `package.json` keeps `release.config.ts` from loading, the `Fix:` line names that `package.json` and says to set `"type": "module"`.
- 2d08096: A run from the source (`MICROEINHUNDERT_SOURCE=true`) keeps Node's compile cache in the package's `node_modules/.cache/<tool>/compile-cache`, no longer in a `src/node_modules` folder.
- 15fa2a9: A command that fails with a long answer prints all of it: the process ended before a pipe that is read slowly had taken what was written, on the Mac after the first 64 KB, and now ends once standard output and standard error have flushed, whatever its exit code. An exception that comes while it waits for them is reported, and neither it nor SIGHUP, SIGINT or SIGTERM changes that code. A git revision that starts with a dash is read as a revision, never as an option.
- 15fa2a9: What a kit says of a failure's cause, in a message or the log, is complete and short:

  - **What an error holds in an Effect `Cause`** is named, every defect once and five at most (`cause=TypeError: …`), where the text said only "Constructor adapter can only throw schema issues".
  - **A failed validation** says what was expected and where (`cause=Expected number at ["count"]`), in place of nothing or of the whole tree of the Schema.
  - **A failure of the file system or a process** is told once, with the system's error (`PlatformError: NotFound: FileSystem.open (/config) (cause=Error: ENOENT: …)`), and no message holds Effect's type markers.
  - **A value that is no error** is cut at 300 characters.
- 2d08096: A configuration whose load rejects with Effect's `Fiber.runLoop: Not a valid effect` as a bare string, as Effect's runtime rejects it, now names a rebuild as the possible cause like the `Error` form, and a `TypeError` reading `bind` of `null` or any other bug of the configuration is no longer told to retry.
- 2d08096: In a checkout that holds release-kit's `src/`, the `release-kit` stand-in runs the bin from there where `dist/` is missing or cannot be loaded, instead of stopping with the build to run.
- 2d08096: The reusable workflow takes an optional `build-setup` input, a command run only in the jobs that build, after `setup`, for what only the build needs (a browser install, a code generator). `setup` is unchanged and still runs in every job. Run `npx release-kit workflow` to write the new copy.
- 2d08096: A configuration that cannot load because it imports a name its module does not export now says why. If the module is a chunk of a bundle that a build is rewriting, the message says to retry in a moment. If it is a package whose installed build is older than the configuration, the message names the build to run or the update to install.
- 5afc492: An upload to a GitHub Release that broke off no longer counts as attached: GitHub may keep the file's name without its bytes, and the next run now deletes that and uploads the file again. The digest GitHub recorded is compared with the file's, and a file that arrived altered is deleted and fails the job. A file is uploaded as a stream, so its size no longer decides the memory the job takes, and an upload fails once no byte moved for a minute, or once GitHub gave no answer five minutes after the last one, where it failed after 30 seconds in all.
- 2d08096: The `release-kit` command now starts through the kit launcher that every kit of this family shares. A build that cannot run now says `release-kit cannot run:`, why, and on a `Fix:` line the build to run. Setting `MICROEINHUNDERT_SOURCE=true` runs the kit from its source where the package holds it, without trying the build.
- 2d08096: A configuration whose first `release` lane has `approval: false` while an npm target is released into it is refused, with a fix that names `approval: true`: npm stages every version into that lane until a maintainer approves it, so `false` could only be misleading.
- 15fa2a9: On a Node.js that is too old for it, `release-kit` now says how to get the right one, after which version it needs and which it found: quit the app that ran it and open it again, or start the app or the command from a shell with a newer Node.js. It says so too where its build is missing, instead of ending with a stack trace or naming a build that would not help.
- caae026: Where npm asks for a one-time password to move a dist-tag, the failure names the trusted publisher's "Allow npm dist-tag" setting and the command that moves it by hand, instead of advising a rerun that fails the same way.
- 15fa2a9: The wait for a spent GitHub rate limit reads `x-ratelimit-reset` only as a whole number of seconds; any other value counts as no reset, so the next try comes after the ordinary pause.
- aa8f0e5: The README names Node.js 26, `"type": "module"` and Changesets among what a repository needs, and links to the guide that takes you from an empty folder to a passing check.
- 5afc492: A site's build no longer sees the workflow's token under the name `GH_TOKEN` either; `GITHUB_TOKEN` was removed from its environment already.
- 2d08096: `release-kit check` now counts the Projects a changeset spans in its problem, so a changeset naming three Projects no longer reads as naming two.
- 2d08096: `release-kit status` no longer fails where the token may not read the repository's Deployments: it reports each lane's intended release and the versions awaiting approval as unconfirmed, with the refusal's message and fix, and still prints the dist-tags, the approval and the settings. The plan jobs still fail on that refusal, since they decide on the rejections the Deployments record.
- 2d08096: `release-kit status` and the settings check of `plan` leave a read unread only where GitHub refused it (403, 404). A GitHub that did not answer after the retries, an answer that was cut off and one release-kit cannot read now fail the command with their own message and fix, instead of passing as "could not read" with exit 0.
- 15fa2a9: A command that cannot load says what was thrown and the build to run also where that is a value with no conversion to a text, such as an object without a prototype. It printed only Node's stack trace of the failed conversion before.
- ca7f18a: The reusable workflow uploads a site for GitHub Pages with `actions/upload-pages-artifact` 5.0.1. Run `npx release-kit workflow` to write the new copy.
- 5afc492: A release job that waits for another run is no longer cancelled when a third one comes, which could leave a version unreleased without a word: up to 100 jobs now wait for their turn in each of the workflow's concurrency groups (`queue: max`). Run `npx release-kit workflow` after the update to write the new copy and commit it. actionlint 1.7.12 does not know `queue` yet, so a repository that lints its workflows with it has to ignore `unexpected key "queue"`.
- 9420a3b: In a git worktree or a submodule that lies inside another repository, `release-kit` never takes the repository around it for its own, also where the worktree's root `package.json` is no valid JSON.

## 0.4.1

### Patch Changes

- 0f843b1: The command line keeps V8's compile cache in `node_modules/.cache/release-kit/compile-cache` beside the package, as the other kits do, so a start after the first one loads the bundle faster. The committed stand-in `bin/release-kit.mjs` now ends with exit code 1 and a `Fix:` line (`npm run build -w @microeinhundert/release-kit`) where the bundle is not built or cannot be loaded, a half-written one included, instead of Node's stack trace (and, for an unbuilt bundle, exit code 2). A command of git, npm or the Site that did not finish now says so in one wording across the kits: "had not finished after <time>", or "was stopped by <signal> before it finished". The supported platforms and Node version are read from one table (`src/app/supported-environment.ts`) that a test holds equal to the manifest's `os` and `engines.node`.
- 0f843b1: The atomic write the bin uses no longer leaves its temporary file behind when the write fails after the file was created, and the source hashes of a build leave out symbolic links below a source. The decoders of the GitHub REST reads and the versioning writes take a string as their typed input.
- 9b09a14: The release pull request writes the blank lines of a changeset's summary into `CHANGELOG.md` as empty lines, instead of the two spaces Changesets' changelog modules indent them with, so a changeset of several paragraphs no longer fails a formatter's check of the changelog. The other lines of the summary keep their indentation under the entry.
- 41fe776: The reusable workflow's jobs restore and save npm's packages in the Actions cache on every runner again, a self-hosted one included. Run `npx release-kit workflow` after the update to write the new copy.
- 0f843b1: A manual run's `reject` input is now recorded: the plan job starts the deploy job of the rejected version's target and lane, which records the rejection and deletes the draft GitHub Release. Before, only the release job recorded it, and a run that only rejects never started that job, so the run ended green with nothing recorded. The same run no longer stages the version again where npm freed it before it was tagged: the plan counts the version the input names as rejected once the registry lacks it. Each deploy job now writes its own summary (`Deployments of <project>`: the rejection it recorded, approved, superseded and rejected versions, deployments, sign-offs awaited, drift, followers to come), since the release job's summary is missing from a run that releases nothing; the release job's summary keeps the releases. The publish and release jobs find every npm artifact they need before their first write, so a missing or mismatched one fails the job with nothing staged or tagged. A deploy job that fails after it recorded the rejection still says in its summary that the rejection is recorded. A GitHub Deployment that is closed (succeeded, failed, a recorded rejection included, or inactive) keeps its status: no later job adds a status to it, and a version superseded before it had a Deployment gets none made. An approval is finished on a new Deployment where the version's Deployment was closed before (inactive or failed), so its published GitHub Release always has a successful Deployment. `release-kit reject` and the `reject` input refuse a version whose Deployment succeeded, was superseded or ended in an error, saying which, instead of marking a released version as rejected. The workflow file is unchanged.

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
