# @microeinhundert/agent-kit

The agent's own deterministic commands: a pull request's checks that an agent's word must not decide (`owner-approval`, `merge-gate`), and the claim protocol that decides which run works which issue (`claim`, `release`, `state`, `fail`, `queue`). Private, never published, no release configuration. TypeScript runs on Node's own type stripping, so a job runs the commands after the install action with no build step.

`owner-approval` and `merge-gate` take `--pr <number>` and `--repository <owner/name>`; every command takes `--repository`. They read GitHub through `gh api` on REST paths only (the token comes from `GH_TOKEN` or `GITHUB_TOKEN` of the environment; lists are read with `per_page=100&page=N`, since `--paginate` is unreliable on them). A usage error never reads as a refusal or a pass: the entry runs `failClosedTeardown` of `@microeinhundert/effect-kit` (0 on success, the failure's own code, 2 otherwise), so exit 0 is a printed `passed` verdict only; a built-in flag that ends the program as a success (`--help`, `--version`, `--completions`) records no verdict and exits 2 (`AnswerRecord`). `--pr` must be a positive integer and `--repository` is `RepositoryShorthand` of `@microeinhundert/git` (`owner/name`). The pull request's `changed_files` is the total of its file list (GitHub lists at most 3000 files), so a protected path past the cap cannot go unseen. Lists are read as a stream of pages, capped at 100 pages, and the check runs of a commit fail the read when fewer runs came back than the wrapper's `total_count` states, so a short page that is not the last cannot hide a failing run. `protected-paths.json` refuses an empty glob and one starting with `!`, which Effect's `Glob` would read as text. Timestamps are decoded as dates, so a malformed one is exit code 2. A refusal prints a short report on standard output that names every reason.

| Exit code | Meaning                                                                                                                                                                                                                                                                 |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0         | passed: a `passed` verdict was printed, and nothing else (`--help`, `--version` and `--completions` alone end with 2)                                                                                                                                                   |
| 1         | refused: the report on standard output lists every reason                                                                                                                                                                                                               |
| 2         | GitHub could not be read (`gh` missing, signed out, refused, a reply of an unexpected shape, a list past 100 pages or shorter than its stated total), or the command line was misused (a usage error, a missing subcommand, a defect): the message is on standard error |

```sh
npm run -s owner-approval --workspace=@microeinhundert/agent-kit -- --pr 123 --repository owner/name
npm run -s merge-gate --workspace=@microeinhundert/agent-kit -- --pr 123 --repository owner/name
```

The commands of the claim protocol write too, which only `gh api --method <M> <path> --input -` does (`GitHubWriter`, `src/shared/api/github-writer.ts`: the JSON body on standard input, the same deadline and failure as a read, `null` for an answer with no body). Every write of a feature goes through that one service, so that the transport can change in one place.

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

## The claim protocol

A claim says which run works an issue. GitHub offers no compare-and-swap on a comment, so a claim is a comment that is never edited, and the decision is made from the order of the comments' ids. The model is [`tooling/models/Claim.tla`](tooling/models/Claim.tla) (`claim-task.model.test.ts` checks it with `everystate`, in `npm run test:models`, which `test` and `test:coverage` leave out): it keeps `Sound` (a run that believes it holds the issue is the holder) and `SafeWrite` (a state write lands only while its run is the holder), and its variants without the listing, without the settle delay and without the margin break them.

Before it posts anything, a run refuses (exit 1, naming the reason) to claim an issue that carries `ready-for-human`, `needs-info` or `agent-pause`, is closed, or whose state is `parked`.

1. A run posts a claim comment. GitHub gives it an id higher than every earlier one and a creation time; the claim is live from then for `ttlMinutes`, by GitHub's clock.
2. It waits the settle delay (3 s), lists the issue's comments and decides, judging the claims at the later of its own clock and the creation time GitHub gave its claim: it holds the issue when its claim is live and every live claim with a lower id is its own. Otherwise it deletes the claim it just posted (only that one) and says who holds the issue until when; for a renewal that loses it says the renewal was refused and that the run still holds the issue until then. Where the attempt breaks off after the post (a failed read or write, an interruption), the claim just posted is deleted too, so after exit 2 from `claim` the run leaves no claim of this attempt (should that delete fail too, the claim expires) and `release` is safe to run.
3. A holder renews by claiming again before its last claim ends; a renewal that loses keeps the older claims. A run that is done runs `release`; a run that dies leaves its claims, which free the issue when they expire. A winning claim deletes every expired claim, anyone's.
4. A holder writes the state only while its claims have more than 5 minutes left (the margin).

Assumed, not proven (the model states all three): a listing made after the settle delay shows every claim with a lower id than the run's own, a write lands within the margin of the look at the clock, and the clock of a run agrees with GitHub's within the margin (the code compares GitHub's `created_at` with the clock of the process, never reads a time before the claim it just posted, and a skew beyond the margin breaks `SafeWrite`).

A comment listing that spans more than one page is read again, and only a listing that holds the same comment ids twice in a row is used (at most 3 more reads, then exit 2), since a comment deleted while the pages are read shifts the others out of sight. A delete of a claim that GitHub refuses (for example 404, because another run swept it) is followed by a new listing and fails only where a claim of the run is still there.

Only the repository owner's comments count (`repos/<repository>`, `owner.login`): a marker in anyone else's comment, in a comment of an account that is gone (`user: null`) and a marker that does not decode is ignored. With a token whose comments are not authored by the repository owner (an organization repository with the `GITHUB_TOKEN` of a workflow, whose comments are the bot's), no claim ever counts: every `claim` then wins nothing it can see, so the protocol needs a token of the owner's account there.

### Commands

All take `--repository <owner/name>`; the first four take `--issue <positive integer>` and `--run <non-empty id>`. Exit codes are those of the table above: 0 answered yes, 1 refused with the reason on standard output, 2 GitHub unreadable or a usage error.

| Command   | Flags                                                                      | Does                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `claim`   | `--ttl-minutes` (5 to 720, default 120)                                    | Claims or renews as above. A win puts the label `in-progress` on the issue and prints `claim: run <run> holds issue #<n> until <ISO time>`; a refusal or a loss exits 1.                                                                                                                                                                                                                                                |
| `release` |                                                                            | Deletes every claim comment of the run, none being no failure.                                                                                                                                                                                                                                                                                                                                                          |
| `state`   | `--branch`, `--pr`, `--last-step`, `--next-step`, `--brief` (all optional) | Refuses (exit 1) unless the run holds the issue with more than the margin left; otherwise edits the one state comment (posting it only where there is none) and prints the state as JSON. A flag left out keeps its value.                                                                                                                                                                                              |
| `fail`    | `--tried <text>`                                                           | Same check; appends a failure to the state. The first prints `fail: recorded`. The second parks the issue: the state is `parked`, the label `in-progress` goes off, `ready-for-human` goes on, the owner is assigned, the run's claims go (last), and it prints `fail: parked`. Run again on a parked issue it appends no failure and does the steps again, also for the run of the last failure whose claims are gone. |
| `queue`   |                                                                            | Prints one JSON object of the open issues (pull requests left out), see below. Exit 0.                                                                                                                                                                                                                                                                                                                                  |

```sh
npm run -s claim --workspace=@microeinhundert/agent-kit -- --repository owner/name --issue 12 --run "$RUN_ID" --ttl-minutes 120
npm run -s queue --workspace=@microeinhundert/agent-kit -- --repository owner/name
```

### Comment formats

- **Claim**: first line `<!-- agent-kit:claim {"run":"<run>","ttlMinutes":<n>} -->`, then `Claimed by run \`<run>\` for <n> minutes.`
- **State**: first line `<!-- agent-kit:state <json> -->` with `{ branch?, pullRequest?, lastStep?, nextStep?, brief?, failures: [{ at, run, tried }], parked, updatedAt, updatedBy }`, then the same state as a readable list (and a "Failures" list where there are any). One per issue: where several are listed the lowest id is the state and the next write deletes the others.

The JSON is written with `>` as `\u003e`, so a text holding `-->` cannot close the HTML comment early; JSON reads it back unchanged.

### `queue`

`{ "status": "paused", "pausedBy": [<numbers>] }` and nothing else where any open issue has the label `agent-pause`. Otherwise `{ "status": "open", "inProgress": […], "untriaged": […], "ready": […], "waitingForOwner": […] }`, each issue in the first list that takes it: `waitingForOwner` (`ready-for-human` or `needs-info`), `inProgress` (`in-progress`; with its `state` and its `claim` `{ holder, until }`, each `null` where there is none or the claim ran out), `ready` (`ready-for-agent`), `untriaged` (filed by hand by the owner, that is with no GitHub App, or labelled `needs-triage`; not assigned to the owner and not `wontfix`). Any other issue is left out. An entry is `{ number, title, labels, byOwner, priority }`, and a list is ordered `priority` first, then the owner's hand-filed issues, then by number.

## Layout

The decision is pure and separate from the reads: `src/features/owner-approval/lib/` and `src/features/merge-gate/lib/` take facts and return the reasons, `src/features/*/api/` read GitHub through `GitHub` (`src/shared/api/github.ts`, scripted in tests with `GitHub.layerFrom` or run over a scripted spawner, `scriptedSpawner` and `hangingSpawner` of `@microeinhundert/test-kit`), `src/features/claim/` and `src/features/queue/` hold the claim protocol (`lib/` its decisions, `model/` its comment formats and records, `api/` its reads and writes), `src/app/cli.ts` is the entry. `data/` is protected, with the modules above and the manifest: a change to them needs the owner's approval.
