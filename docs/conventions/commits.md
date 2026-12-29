# Commits

Every commit's subject and every pull request's title follow [Conventional Commits](https://www.conventionalcommits.org/). A squash merge makes the title the subject on `main`, so the two share one form.

## The form of a subject

```text
type(scope)!: description
```

- **Type**: one of the [types](#types), in lower case.
- **Scope**: at most one of the [scopes](#scopes), or none and no parentheses.
- **`!`**: only where the change breaks who uses the changed code or product.
- **Description**: what the change does, in the imperative, starting in lower case unless with a name, without a full stop. The length is free: say the whole change. An issue's number in parentheses may close it.

```text
feat(harness): check every commit message (#3183)
fix(git): read the merge base of a shallow clone
refactor(effect-kit)!: name a deadline's parts
build: update Effect to 4.2.1
revert: take the shared cache back out
```

A wrong type, scope or form [is refused](#where-it-is-checked); how the description is worded is for review.

## Types

| Type       | For                                                                        |
| ---------- | -------------------------------------------------------------------------- |
| `feat`     | something its users can do that they could not before                      |
| `fix`      | behaviour that was wrong                                                   |
| `docs`     | documents and comments alone                                               |
| `style`    | how code is formatted or written, with no change of structure or behaviour |
| `refactor` | how code is structured, with no change of behaviour                        |
| `perf`     | the same behaviour in less time or memory                                  |
| `test`     | tests alone                                                                |
| `build`    | dependencies, manifests, bundling and packing                              |
| `ci`       | the workflows                                                              |
| `chore`    | upkeep that is none of the others                                          |
| `revert`   | an earlier change taken back                                               |

A change of several types takes the one its users notice most: a `feat` with its tests and documents is a `feat`. A type releases nothing: the changesets alone decide versions.

## Scopes

- **A project's folder in `projects/`**, for a change anywhere inside that project, its packages and apps included.
- **A shared app's or package's folder in `apps/` or `packages/`.**
- **`harness`**: the agent instructions, skills, hooks, conventions and root tooling.
- **`release`**: the release pull requests.
- **None**: a change across several of these.

A new project is a scope once its folder holds its `AGENTS.md`, a new app or package once it holds its `package.json`; what a checkout keeps of a removed one is none. A refusal lists them all.

## Where it is checked

- **A commit**: by the `commit-msg` hook, in every worktree ([The commit hook](#the-commit-hook)). It passes the subjects git writes itself: `Merge …`, `Revert "…"`, `Reapply "…"`, `fixup!`, `squash!` and `amend!`.
- **A title**: by the job `Title` of [`pull-request-title.yml`](../../.github/workflows/pull-request-title.yml), which refuses those forms. Give a pull request that takes a change back a title of type `revert`.

To check a title before you open the pull request, at the repository's root: `printf '%s' '<title>' | npx --no-install repository-checks commit-subject --title`.

## The commit hook

`.githooks/commit-msg` checks the subject of every commit against this file. An install switches it on for the whole clone ([`scripts/switch-on-hooks.sh`](../../scripts/switch-on-hooks.sh)). Each worktree runs its own copy, so one whose branch is older than the hook commits without it.

- **A refusal** names every fault and lists the types and scopes. Nothing was committed, and what was staged still is: correct the subject and commit again.
- **"This subject was not checked"**: the commit went through, since the check could not run. Do what the note names (most often the install), and hold the subject against this file yourself.
- **"The repository's own hooks stay off"**, from an install: the clone has a `core.hooksPath` or a hook that a person put there. It stays; say so on the ticket.
- **`git rebase`, `git cherry-pick` and `git revert`** run no such hook, so their commits keep the subjects they have.
- **An absolute `core.hooksPath`** comes from Claude Code, which rewrites the setting when it creates a worktree (`anthropics/claude-code#27474`). git then runs the main checkout's copy everywhere, and that copy hands over to the worktree's own. While the main checkout stands on a branch without `.githooks/`, no commit of the clone is checked, without a word, until the next install of a checkout that has the hook sets the path back. CI's check of the title still holds.

## Continuing on a session branch whose pull request has merged

A squash merge leaves the branch's old commits on `origin/<branch>` while `main` holds one new commit. Restarting the branch from `main` then needs a force push, which an auto-mode session refuses. Instead make a merge commit whose tree is `main`'s and whose parents are `main` and the old remote branch, so the push is a fast-forward:

```sh
git fetch origin
git switch -C <branch> origin/main
git merge -s ours origin/<branch> -m "Merge the session branch's squash-merged history"
git push origin <branch>
```

Work on from that commit. The branch's history keeps the squashed commits, which is the price of no force push; a fresh branch name from `origin/main` avoids it where the session may use one.
