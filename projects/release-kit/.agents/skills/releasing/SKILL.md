---
name: releasing
description: Operating release-kit in this repository - the release pull request and handing it to the owner to merge when the user asks for a release, a failed release run, a release that waits for files, a rollback, sign-off or rejection, and the hand-off for npm approval. Use when `release-kit check` fails, or when the user asks to release, roll back or check what is released.
---

# Releasing with release-kit

release-kit plans every run from what GitHub and npm hold and acts only through steps that repeat safely, so operating it is reading what it reports and doing the step it names. Four steps stay with people: `setup` (a repository admin, once), the merge of a release pull request (the owner, every release), the two-factor approval of a staged npm version (the maintainer, every release), and building and attaching a release file whose `builder` is `'person'` (whoever has the machine for it, every release of a target that has one). Everything else here is the agent's.

**To hand off** a step is to open a `ready-for-human` issue assigned to the owner ([Issue tracker](../../../../../docs/agents/issue-tracker.md#the-states-of-an-issue)) that holds the exact command or page, what it does and what follows, one issue for the steps of one release. Where the release has an issue of its own, that issue takes the label and the assignment.

`release-kit` below is `node projects/release-kit/packages/release-kit/bin/release-kit.mjs`, run from the repository root; build it first where `dist/` is missing (`npx turbo run build --filter=@microeinhundert/release-kit`). The GitHub calls are `gh api` on the REST endpoints, `R` being the path [Issue tracker](../../../../../docs/agents/issue-tracker.md) writes out.

## The Projects

A Project is one `release.config.ts` (`git ls-files '*release.config.ts'`); its targets are the packages, sites or files it releases, each into its lanes. Its thin workflow is the file of `.github/workflows/` whose `config:` input names that path (`grep -l 'config: <path>' .github/workflows/*.yml`). The docs site (`projects/release-kit/apps/docs/content/docs/`, served at `/release-kit/`) is the reference for everything below; read its page before acting on a case this skill does not cover.

## 1. A change to a released package carries a changeset

[Releases](../../../../../docs/conventions/releases.md) says when one is due, how it is written and how a version comes about. The work is done when `release-kit check --base origin/main` passes.

**A package's first release** needs a credential: npm offers a trusted publisher only for a package it already holds, so the first version stages with the repository secret `NPM_TOKEN`. Before the release pull request is merged, hand off storing the token where `setup` names it missing, and once the version is approved, hand off adding the trusted publisher on npmjs.com.

## 2. Releasing: the release pull request

A push to `main` with pending changesets opens or updates the Project's release pull request on `changeset-release/<name>` (`<name>` is the configuration's `name`), titled `chore(release): <name>: <package> <version>, …` and described by each release's changelog entry. Merging it is the release. A version set by hand in a manifest is not released while a pending changeset bumps its workspace (the plan says so in a notice): release it through the release pull request instead. Once no pending changeset names a package of the Project, the next run closes a release pull request still open, saying why in its body.

When the owner asks for a release on an issue:

1. Find it: `gh api 'R/pulls?head=microeinhundert:changeset-release/<name>&state=open'`. None means nothing is pending for that Project: say so on the issue and close it.
2. Comment its title and body (the versions and changelog entries) on the issue before the merge, unless the issue already names the versions.
3. Hand it to the owner to merge, with a ["Ready to merge"](../../../../../docs/agents/issue-tracker.md#a-sessions-comments) comment on the issue, assigned to them. The pull request carries no check run (the release workflow opens it with its job's token, which starts no workflow), so wait for none, and say in the comment that the release run's Verify job checks the merge commit before anything is released. The owner merges with their own token, so the push to `main` starts the Project's workflow.
4. Once the owner has merged it, follow the run (section 3) until each version is staged, then hand off (section 4). A version that waits for files is handed off as well (section 6).

## 3. Reading a run

- The latest run of a Project: `gh api 'R/actions/workflows/<workflow file>/runs?branch=main&per_page=1'`.
- A failed run: its jobs (`gh api R/actions/runs/<id>/jobs`) and each failed job's annotations (`gh api <check_run_url>/annotations`). Every release-kit failure is one annotation: what is wrong, then a `Fix:` line. Do the fix.
- A fix that says to rerun (GitHub or npm did not answer, a run was cut off): `gh api -X POST R/actions/runs/<id>/rerun-failed-jobs`. Every step probes before it writes, so a rerun ends where an uncut run ends. GitHub refuses to rerun a run older than 30 days: propose a new version then.
- `release-kit status --config <path>` shows, writing nothing, each lane's intended release, its current release, the versions awaiting approval, how each lane is approved and every setting that drifted from what `setup` makes. For a `files` target it shows, under "Files of `<package>`", the version released in each lane and every unfinished version with what it waits for (section 6). A drifted setting is the admin's: hand off the `release-kit setup --config <path>` that clears it, naming the setting. A setting listed under "release-kit could not check these settings" is neither drifted nor set up: it is unconfirmed (below).

## From a cloud session

What the proxy refuses is in [Issue tracker](../../../../../docs/agents/issue-tracker.md). For a release that means:

- **Confirmable**: changesets and `release-kit check`; the release pull request and whether it has merged; workflow runs, their jobs and annotations; tags and GitHub Releases; whether immutable releases are on; what npm holds (`npm view <package> versions dist-tags`).
- **Not confirmable**: the `NPM_TOKEN` secret, the lane environments (their refs and reviewers) and the GitHub Pages source. `status` lists them under "release-kit could not check these settings", with the refusal, and reports the rest; where the Deployments are refused it fails naming that read, and the lanes' intended releases and the versions awaiting approval are unconfirmed too.
- **A hand-off from there** lists each of those as unconfirmed, never as done or drifted, with `release-kit status --config <path>` to run on the maintainer's machine, where their token reads them.

## 4. Approval is the maintainer's

A staged npm version waits for the maintainer's two-factor approval; the run's summary and `status` list it. Hand off with the exact command, run in a checkout with their npm login and `gh` signed in:

```sh
release-kit approve --config <path> <package>@<version>
```

or the approval on npmjs.com, after which the next run of the workflow finishes the release (a manual run starts one, section 5). After the approval, check with `status` that the lane's intended release is the version.

## 5. Manual runs: deploy, roll back, sign off, record a rejection

A manual run of the Project's workflow on `main`:

```sh
gh api -X POST R/actions/workflows/<workflow file>/dispatches -f ref=main -f 'inputs[target]=<package>' -f 'inputs[version]=<version>' -f 'inputs[lane]=<lane>'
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

  The person builds the file first, unless its entry names a `buildScript`, which `attach` runs. `--file <name>` attaches one file, where several machines build them. An agent runs `attach` itself only when the issue asks for it and the machine can build the file. The last file attached starts the run that publishes the release.

- **Its draft lacks files from the workflow.** A run is still going, or it failed: follow it (section 3). Where a file was deleted from the draft, rerun the whole run: `gh api -X POST R/actions/runs/<id>/rerun`.
  Where that run is older than 30 days, GitHub refuses: propose a new version, and giving this one up where that is still possible.
- **Its workspace has no target any more.** The draft is never published without its files: ask [on the issue](../../../../../docs/agents/issue-tracker.md#a-sessions-comments) whether to put the target back until the version is released, or to give the version up as the notice says.
- **It has every file and is published once npm approves it.** Hand off the approval (section 4). Attaching and approving work in either order.
- **It has every file and a run publishes it, or it is published but not recorded as released.** Start a run where none is going (section 5, no inputs).
- **It is tagged, but no GitHub Release of it is seen.** The token may not push to the repository, and GitHub shows drafts to no other: hand off a run of `status`, saying that the state is unconfirmed.

Giving a version up is final: its draft and the files on it are deleted, the tag stays, and its number is never used again. Do it only when the owner asks for that version by name, on an issue.

- **Files alone**: the manual run with `reject` (section 5).
- **Beside an npm target**: hand off `release-kit reject --config <path> <package>@<version>`, which gives up both. Once npm has published the version it is refused: the missing file has to be attached.
- **Beside a Pages target**: not possible. Release a new version.

A wrong file on a draft is deleted by the person on the draft's page while no run is in progress, then attached again. A published release never changes: release a new version.
