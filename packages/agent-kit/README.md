# @microeinhundert/agent-kit

The agent's own deterministic commands: a pull request's checks that an agent's word must not decide. Private, never published, no release configuration. TypeScript runs on Node's own type stripping, so a job runs the commands after the install action with no build step.

Both commands take `--pr <number>` and `--repository <owner/name>` and read GitHub through `gh api` on REST paths only (the token comes from `GH_TOKEN` or `GITHUB_TOKEN` of the environment; lists are read with `per_page=100&page=N`, since `--paginate` is unreliable on them). A usage error never reads as a refusal or a pass: the entry runs `failClosedTeardown` of `@microeinhundert/effect-kit` (0 on success, the failure's own code, 2 otherwise), so exit 0 is a printed `passed` verdict only; a built-in flag that ends the program as a success (`--help`, `--version`, `--completions`) records no verdict and exits 2 (`AnswerRecord`). `--pr` must be a positive integer and `--repository` is `RepositoryShorthand` of `@microeinhundert/git` (`owner/name`). The pull request's `changed_files` is the total of its file list (GitHub lists at most 3000 files), so a protected path past the cap cannot go unseen. Lists are read as a stream of pages, capped at 100 pages, and the check runs of a commit fail the read when fewer runs came back than the wrapper's `total_count` states, so a short page that is not the last cannot hide a failing run. `protected-paths.json` refuses an empty glob and one starting with `!`, which Effect's `Glob` would read as text. Timestamps are decoded as dates, so a malformed one is exit code 2. A refusal prints a short report on standard output that names every reason.

| Exit code | Meaning                                                                                                                                                                                                                                                                 |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0         | passed: a `passed` verdict was printed, and nothing else (`--help`, `--version` and `--completions` alone end with 2)                                                                                                                                                   |
| 1         | refused: the report on standard output lists every reason                                                                                                                                                                                                               |
| 2         | GitHub could not be read (`gh` missing, signed out, refused, a reply of an unexpected shape, a list past 100 pages or shorter than its stated total), or the command line was misused (a usage error, a missing subcommand, a defect): the message is on standard error |

```sh
npm run -s owner-approval --workspace=@microeinhundert/agent-kit -- --pr 123 --repository owner/name
npm run -s merge-gate --workspace=@microeinhundert/agent-kit -- --pr 123 --repository owner/name
```

## `owner-approval`

Passes when the pull request changes no protected path, or when the owner approved it. The changed files are `repos/<repository>/pulls/<n>/files`; a renamed file counts under both names. The protected paths are the globs of [`data/protected-paths.json`](data/protected-paths.json) (Effect's `Glob` with `dot`, through `matchesAnyGlob` of effect-kit: `*` within a segment, `**` across segments, dotfiles included): the harness configuration, the Claude settings, the owner-approval workflow, this package's data and manifest, the entry and the modules the owner-approval command imports (listed by file, so adding a command needs no approval), so weakening the check needs the approval too. `tests/files/protected-paths.workspace.test.ts` follows the imports of the owner-approval command inside the package and fails on a module no glob covers.

### How an approval is told from an agent's own label

The owner approves by setting the label `owner-approved` **in the GitHub UI**. The check passes only when

1. the label is on the pull request now, and
2. its most recent `labeled` event (`repos/<repository>/issues/<n>/events`) has no `performed_via_github_app` and its `actor.login` is the repository owner's login (`repos/<repository>`, `owner.login`).

Every action an agent session performs carries `performed_via_github_app.slug == "claude"`, while the owner's clicks in the UI carry none, and both share one login: the login alone cannot tell them apart, the app can. A label set through any app is therefore not an approval, and the report says so and says how to approve.

## `merge-gate`

Answers whether the agent may merge the pull request. It refuses when the pull request is not open or is a draft, reads the check runs of the head commit (`repos/<repository>/commits/<sha>/check-runs`), and requires

- every name of [`data/required-checks.json`](data/required-checks.json) to have run on the commit, and
- the latest run (the one that started last) of every name on the commit, required or not, to be completed with the conclusion `success`, `skipped` or `neutral`. A missing, queued, in progress, failed, cancelled or timed out check is a named reason.

`tests/files/required-checks.workspace.test.ts` fails when a required name is not the `name:` of a job of a workflow triggered by `pull_request` or `pull_request_target`, since such a check would never appear on a pull request.

## Layout

The decision is pure and separate from the reads: `src/features/owner-approval/lib/` and `src/features/merge-gate/lib/` take facts and return the reasons, `src/features/*/api/` read GitHub through `GitHub` (`src/shared/api/github.ts`, scripted in tests with `GitHub.layerFrom` or run over a scripted spawner, `scriptedSpawner` and `hangingSpawner` of `@microeinhundert/test-kit`), `src/app/cli.ts` is the entry. `data/` is protected, with the modules above and the manifest: a change to them needs the owner's approval.
