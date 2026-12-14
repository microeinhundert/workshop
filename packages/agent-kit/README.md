# @microeinhundert/agent-kit

The agent's own deterministic commands: a pull request's checks that an agent's word must not decide. `owner-approval` refuses a pull request that changes a protected path until the owner approved it, and `merge-gate` answers from the pull request's check runs whether the agent may merge it. The package is private and never published. TypeScript runs on Node's own type stripping, so a job runs the commands after the install action with no build step.

## Usage

Both commands take `--pr <number>` and `--repository <owner/name>` and read GitHub through `gh api` on REST paths only; the token comes from `GH_TOKEN` or `GITHUB_TOKEN` of the environment.

```sh
npm run -s owner-approval --workspace=@microeinhundert/agent-kit -- --pr 123 --repository owner/name
npm run -s merge-gate --workspace=@microeinhundert/agent-kit -- --pr 123 --repository owner/name
```

A usage error never reads as a refusal or a pass: exit 0 is a printed `passed` verdict only. A built-in flag that ends the program as a success (`--help`, `--version`, `--completions`, or `--wizard` declined) records no verdict and exits 2. `--pr` must be a positive integer and `--repository` the shorthand `owner/name`. A refusal prints a short report on standard output that names every reason.

| Exit code | Meaning                                                                                                                                                                                                                                                                 |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0         | passed: a `passed` verdict was printed, and nothing else                                                                                                                                                                                                                |
| 1         | refused: the report on standard output lists every reason                                                                                                                                                                                                               |
| 2         | GitHub could not be read (`gh` missing, signed out, refused, a reply of an unexpected shape, a list past 100 pages or shorter than its stated total), or the command line was misused (a usage error, a missing subcommand, a defect): the message is on standard error |

## Reference

### `owner-approval`

Passes when the pull request changes no protected path, or when the owner approved it. A renamed file counts under both names. The protected paths are the globs of [`data/protected-paths.json`](data/protected-paths.json) (`*` within a segment, `**` across segments, dotfiles included): the harness configuration, the Claude settings, the owner-approval workflow, this package's own data and manifest, and every module the command line loads when it starts: this package's, and the manifests, entries and modules of the workspace packages they import, so weakening the check needs the approval too. The file's globs may not be empty or start with `!`.

The pull request's `changed_files` is the total of its file list (GitHub lists at most 3000 files), so a protected path past the cap cannot go unseen.

The owner approves by setting the label `owner-approved` **in the GitHub UI**. The check passes only when

1. the label is on the pull request now, and
2. its most recent `labeled` event (`repos/<repository>/issues/<n>/events`) has no `performed_via_github_app` and its `actor.login` is the repository owner's login (`repos/<repository>`, `owner.login`).

Every action an agent session performs carries `performed_via_github_app.slug == "claude"`, while the owner's clicks in the UI carry none, and both share one login: the login alone cannot tell them apart, the app can. A label set through any app is therefore not an approval, and the report says so and says how to approve.

### `merge-gate`

Answers whether the agent may merge the pull request. It refuses when the pull request is not open or is a draft, reads the check runs of the head commit, and requires

- every name of [`data/required-checks.json`](data/required-checks.json) to have run on the commit, and
- the latest run (the one that started last) of every name on the commit, required or not, to be completed with the conclusion `success`, `skipped` or `neutral`. A missing, queued, in progress, failed, cancelled or timed out check is a named reason.

The check runs of a commit fail the read when fewer runs came back than the response states, so a short page that is not the last cannot hide a failing run.

## Development

Contributor notes, including what the owner must approve in this package, are in [`AGENTS.md`](AGENTS.md).
