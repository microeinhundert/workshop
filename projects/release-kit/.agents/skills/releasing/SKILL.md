---
name: releasing
description: Operating release-kit in this repository - the changeset a change to a released package needs, the release pull request and merging it when the user asks for a release, a failed release run, a release that waits for files, a rollback, sign-off or rejection, and the hand-off for npm approval. Use when a change touches a workspace a `release.config.ts` target ships, when `release-kit check` fails, or when the user asks to release, roll back or check what is released.
---

# Releasing with release-kit

release-kit plans every run from what GitHub and npm hold and acts only through steps that repeat safely, so operating it is reading what it reports and doing the step it names. Three steps stay with people: `setup` (a repository admin, once), the two-factor approval of a staged npm version (the maintainer, every release), and building and attaching a release file whose `builder` is `'person'` (whoever has the machine for it, every release of a target that has one). Everything else here is the agent's.

`release-kit` below is `node projects/release-kit/packages/release-kit/bin/release-kit.mjs`, run from the repository root; build it first where `dist/` is missing (`npx turbo run build --filter=@microeinhundert/release-kit`). The GitHub calls are `gh api` on the REST endpoints, with `{owner}/{repo}` the repository's.

## The Projects

A Project is one `release.config.ts` (`git ls-files '*release.config.ts'`); its targets are the packages, sites or files it releases, each into its lanes. Its thin workflow is the file of `.github/workflows/` whose `config:` input names that path (`grep -l 'config: <path>' .github/workflows/*.yml`). The docs site (`projects/release-kit/apps/docs/content/docs/`, served at `/release-kit/`) is the reference for everything below; read its page before acting on a case this skill does not cover.

## 1. A change to a released package carries a changeset

Run `release-kit check --base origin/main` before handing a change off; the stop check runs it too. It passes, or names each target whose feeding workspaces changed with no changeset covering them.

**A dependency update needs none**, whoever makes it: a change that only raises versions of dependencies a manifest already names (`dependencies`, `devDependencies`, `optionalDependencies`), or of actions a workflow already uses. It ships with the package's next release, and the notice of each release run names it until then. **A security fix is released at once** by a changeset written by hand, `patch` and naming each published package the fix reaches. It goes into the pull request that raises the version, or into one of its own where that one has merged; then release (section 2).

For each target it names, write one changeset, `.changeset/<kebab-case-summary>.md`:

```md
---
'<target package>': patch
---

<One sentence for the target's users: what changed for them, in the changelog's voice.>
```

- **The bump**: `patch` for a fix, `minor` for something new a user can do, `major` for a change a user must adapt to. The changelog sentence describes the change as the user meets it, never the code.
- **A package's first release**: its manifest starts at `0.0.0` with a `minor` changeset, so the release pull request releases it as `0.1.0`; leave the version to that pull request. npm offers a trusted publisher only for a package it already holds, so the first version stages with the repository secret `NPM_TOKEN`: before the release pull request is merged, have the admin store the token where `setup` names it missing, and once the version is approved, hand the maintainer the trusted publisher to add on npmjs.com.
- **One Project per changeset**: a changeset naming packages of two Projects is refused; write one for each.
- **A change that ships nothing** to the target's users (an internal refactor of a feeding workspace, a test helper) takes an empty changeset: `npm run changeset:empty` at the repository root, which runs `changeset add --empty` and formats the file, since the root format check fails on it as written.
- The work is done when `release-kit check` passes.

## 2. Releasing: the release pull request

A push to `main` with pending changesets opens or updates the Project's release pull request on `changeset-release/<name>` (`<name>` is the configuration's `name`), titled `chore(release): <name>: <package> <version>, …` and described by each release's changelog entry. Merging it is the release. A version set by hand in a manifest is not released while a pending changeset bumps its workspace (the plan says so in a notice): merge the release pull request instead. Once no pending changeset names a package of the Project, the next run closes a release pull request still open, saying why in its body.

When the user asks for a release:

1. Find it: `gh api 'repos/{owner}/{repo}/pulls?head={owner}:changeset-release/<name>&state=open'`. None means nothing is pending for that Project: say so.
2. Show the user its title and body (the versions and changelog entries) before merging, unless they already named the versions.
3. Merge it: `gh api -X PUT repos/{owner}/{repo}/pulls/<number>/merge -f merge_method=squash`. The merge is made with the user's token, so the push to `main` starts the Project's workflow. Where the session's GitHub access refuses the merge, give the user the pull request's link to merge instead.
4. Follow the run (section 3) until each version is staged, then hand off (section 4). A version that waits for files is handed off as well (section 6).

## 3. Reading a run

- The latest run of a Project: `gh api 'repos/{owner}/{repo}/actions/workflows/<workflow file>/runs?branch=main&per_page=1'`.
- A failed run: its jobs (`.../actions/runs/<id>/jobs`) and each failed job's annotations (`gh api <check_run_url>/annotations`). Every release-kit failure is one annotation: what is wrong, then a `Fix:` line. Do the fix.
- A fix that says to rerun (GitHub or npm did not answer, a run was cut off): `gh api -X POST repos/{owner}/{repo}/actions/runs/<id>/rerun-failed-jobs`. Every step probes before it writes, so a rerun ends where an uncut run ends. GitHub refuses to rerun a run older than 30 days: propose a new version then.
- `release-kit status --config <path>` shows, writing nothing, each lane's intended release, its current release, the versions awaiting approval, how each lane is approved and every setting that drifted from what `setup` makes. For a `files` target it shows, under "Files of `<package>`", the version released in each lane and every unfinished version with what it waits for (section 6). A drifted setting is the admin's: name it and the `release-kit setup --config <path>` that clears it. A setting listed under "release-kit could not check these settings" is neither drifted nor set up: it is unconfirmed (below).

## From a cloud session

A cloud session's network proxy answers `gh api repos/{owner}/{repo}/actions/secrets`, `/environments` and `/pages` with 403 "… is not permitted through this proxy", and the session's token may be refused the Deployments (403 "Resource not accessible by integration", `deployments=read`). No retry or other token clears either from the session.

- **Confirmable**: changesets and `release-kit check`; the release pull request and its merge; workflow runs, their jobs and annotations; tags and GitHub Releases; whether immutable releases are on; what npm holds (`npm view <package> versions dist-tags`).
- **Not confirmable**: the `NPM_TOKEN` secret, the lane environments (their refs and reviewers) and the GitHub Pages source. `status` lists them under "release-kit could not check these settings", with the refusal, and reports the rest; where the Deployments are refused it fails naming that read, and the lanes' intended releases and the versions awaiting approval are unconfirmed too.
- **The hand-off** lists each of those as unconfirmed, never as done or drifted, and gives the maintainer `release-kit status --config <path>` to run on their machine, where their token reads them.

## 4. Approval is the maintainer's

A staged npm version waits for the maintainer's two-factor approval; the run's summary and `status` list it. Hand off with the exact command, run in a checkout with their npm login and `gh` signed in:

```sh
release-kit approve --config <path> <package>@<version>
```

or the approval on npmjs.com, after which the next run of the workflow finishes the release (a manual run starts one, section 5). After the approval, check with `status` that the lane's intended release is the version.

## 5. Manual runs: deploy, roll back, sign off, record a rejection

A manual run of the Project's workflow on `main`:

```sh
gh api -X POST repos/{owner}/{repo}/actions/workflows/<workflow file>/dispatches -f ref=main -f 'inputs[target]=<package>' -f 'inputs[version]=<version>' -f 'inputs[lane]=<lane>'
```

- **Deploy, roll back or sign off**: `target`, `version` and `lane` move the lane to that published version. A rollback is a deploy of the earlier version; a sign-off a deploy into the next lane of an `after` chain.
- **Record a rejection** the maintainer made on npmjs.com: `-f 'inputs[reject]=<package>@<version>'`, alone. The same input gives up a version of files that has no npm target (section 6).
- **Rehearse**: `-f 'inputs[dry-run]=true'` plans, verifies, builds and rehearses the publish, writing nothing.
- With no inputs it runs as a push would: the release lanes on `main`.

The run refuses a request the plan cannot honour (an undeclared lane, an unpublished or rejected version, a deployment of files alone, which are never rolled back), naming why; follow it as in section 3.

## 6. A version that waits for files

A `files` target attaches files to its version's GitHub Release, which stays a draft until every file is there. A run that leaves a person's file missing ends green: read its summary ("Waiting for files") or `release-kit status --config <path>`, never the run's colour alone. For each unfinished version `status` says one of these:

- **Its draft lacks files from a person.** Hand off the command `status` prints. The person runs it in a checkout of the release's tag, with `gh` signed in to an account that may push:

  ```sh
  git fetch origin tag <tag> && git switch --detach <tag>
  release-kit attach --config <path> <package>@<version>
  ```

  The person builds the file first, unless its entry names a `buildScript`, which `attach` runs. `--file <name>` attaches one file, where several machines build them. An agent runs `attach` itself only when the user asks for it and the machine can build the file. The last file attached starts the run that publishes the release.

- **Its draft lacks files from the workflow.** A run is still going, or it failed: follow it (section 3). Where a file was deleted from the draft, rerun the whole run: `gh api -X POST repos/{owner}/{repo}/actions/runs/<id>/rerun`.
  Where that run is older than 30 days, GitHub refuses: propose a new version, and giving this one up where that is still possible.
- **Its workspace has no target any more.** The draft is never published without its files: ask whether to put the target back until the version is released, or to give the version up as the notice says.
- **It has every file and is published once npm approves it.** Hand off the approval (section 4). Attaching and approving work in either order.
- **It has every file and a run publishes it, or it is published but not recorded as released.** Start a run where none is going (section 5, no inputs).
- **It is tagged, but no GitHub Release of it is seen.** The token may not push to the repository, and GitHub shows drafts to no other: say that the state is unconfirmed, and have the maintainer run `status`.

Giving a version up is final: its draft and the files on it are deleted, the tag stays, and its number is never used again. Do it only when the user asks for that version by name.

- **Files alone**: the manual run with `reject` (section 5).
- **Beside an npm target**: the maintainer runs `release-kit reject --config <path> <package>@<version>`, which gives up both. Once npm has published the version it is refused: the missing file has to be attached.
- **Beside a Pages target**: not possible. Release a new version.

A wrong file on a draft is deleted by the person on the draft's page while no run is in progress, then attached again. A published release never changes: release a new version.
