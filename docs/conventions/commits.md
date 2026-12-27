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

- **A commit**: by the `commit-msg` hook, in every worktree ([The commit hook](../agents/git-workflow.md#the-commit-hook)). It passes the subjects git writes itself: `Merge …`, `Revert "…"`, `Reapply "…"`, `fixup!`, `squash!` and `amend!`.
- **A title**: by the job `Title` of [`pull-request-title.yml`](../../.github/workflows/pull-request-title.yml), which refuses those forms. Give a pull request that takes a change back a title of type `revert`.

To check a title before you open the pull request, at the repository's root: `printf '%s' '<title>' | node packages/repository-checks/src/app/cli.ts --title`.
