# @microeinhundert/agent-kit

The agent's own deterministic commands: a pull request's checks that an agent's word must not decide, and the memory of the agent's work in flight, kept on GitHub. `owner-approval` refuses a pull request that changes a protected path until the owner approved it, and `merge-gate` answers from the pull request's check runs whether the agent may merge it. `claim`, `release`, `state` and `fail` decide which run works which issue and keep its state in one comment, and `queue` rebuilds the work list from the open issues. The package is private and never published. TypeScript runs on Node's own type stripping, so a job runs the commands after the install action with no build step.

## Usage

Every command takes `--repository <owner/name>`; `owner-approval` and `merge-gate` also take `--pr <number>`, and the claim commands `--issue <number>` and `--run <id>`. They read GitHub through `gh api` on REST paths only; the token comes from `GH_TOKEN` or `GITHUB_TOKEN` of the environment.

```sh
npm run -s owner-approval --workspace=@microeinhundert/agent-kit -- --pr 123 --repository owner/name
npm run -s merge-gate --workspace=@microeinhundert/agent-kit -- --pr 123 --repository owner/name
npm run -s claim --workspace=@microeinhundert/agent-kit -- --repository owner/name --issue 12 --run "$RUN_ID"
npm run -s queue --workspace=@microeinhundert/agent-kit -- --repository owner/name
```

A usage error never reads as a refusal or a pass: exit 0 is a printed answer only (a `passed` verdict, or a claim command's result). A built-in flag that ends the program as a success (`--help`, `--version`, `--completions`, or `--wizard` declined) records no verdict and exits 2. `--pr` must be a positive integer and `--repository` the shorthand `owner/name`. A refusal prints a short report on standard output that names every reason.

| Exit code | Meaning                                                                                                                                                                                                                                                                 |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0         | passed or answered: the answer was printed, and nothing else                                                                                                                                                                                                            |
| 1         | refused: the report on standard output lists every reason                                                                                                                                                                                                               |
| 2         | GitHub could not be read (`gh` missing, signed out, refused, a reply of an unexpected shape, a list past 100 pages or shorter than its stated total), or the command line was misused (a usage error, a missing subcommand, a defect): the message is on standard error |

## Reference

### `owner-approval`

Passes when the pull request changes no protected path, or when the owner approved it. A renamed file counts under both names. The protected paths are the globs of [`data/protected-paths.json`](data/protected-paths.json) (`*` within a segment, `**` across segments, dotfiles included): the harness configuration, the Claude settings, the owner-approval workflow and this package's own data, manifest and the code that decides, so weakening the check needs the approval too. The file's globs may not be empty or start with `!`.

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

### The claim protocol

A claim says which run works an issue. GitHub offers no compare-and-swap on a comment, so a claim is a comment that is never edited, and the order of the comments' ids decides:

1. A run posts a claim comment. GitHub gives it an id higher than every earlier one and a creation time; the claim is live from then for its minutes, by GitHub's clock.
2. The run waits 3 seconds (the settle delay), lists the issue's claims and holds the issue when its claim is live and every live claim with a lower id is its own. Otherwise it deletes the claim it just posted, only that one, and says who holds the issue until when.
3. A holder renews by claiming again before its last claim ends. A renewal that loses keeps the older claims, and the answer says that the run still holds the issue until then.
4. A run that is done runs `release`. A run that dies leaves its claims, which free the issue when they expire; a winning claim deletes every expired claim, anyone's.
5. A holder writes the state only while its claims have more than 5 minutes left (the margin).

What the commands guarantee around those steps:

- **No claim on an issue that waits for a person.** `claim` refuses an issue that carries `ready-for-human`, `needs-info` or `agent-pause`, or is closed, before it posts, and again after the settle delay: a label that came on meanwhile makes the claim lose.
- **The label `ready-for-human` alone says a task is parked.** The second failure parks a task (`fail`, below). The owner hands it back by taking the label off: the next claim can then win, and its win empties the state's failures.
- **A failed attempt leaves nothing behind where it can help it.** An attempt that ends in no answer (a failed read or write, an interruption) deletes the claim it posted and takes `in-progress` off where the attempt put it on and no other claim holds the issue. It never deletes a claim of another attempt of the same run, so overlapping calls of one run stay apart. A cleanup step that fails prints one line on standard error; after exit 2 from `claim`, run `release`, which deletes whatever claim of the run is left.
- **Only the repository owner's comments count.** A claim or state marker in anyone else's comment, in a comment of an account that is gone, or one that does not decode is ignored.
- **A listing that changes under the read is read again.** A listing of comments or of open issues that spans more than one page is used only once two reads in a row hold the same ids (at most 3 more reads, then exit 2), since a comment deleted meanwhile shifts the others out of sight.

The protocol is model-checked: [`tooling/models/Claim.tla`](tooling/models/Claim.tla) keeps two promises over every reachable state of two runs, one of which may die, with claims that expire and are renewed: a run that believes it holds the issue is the holder, and a state write lands only while its run is the holder. The model's variants without the listing, without the settle delay and without the margin each break one. What it assumes is under [Limits](#limits).

### The claim commands

All take `--repository <owner/name>`; the first four take `--issue <positive integer>` and `--run <non-empty id>`. Exit codes are those of the table under Usage: 0 answered yes, 1 refused with the reason on standard output, 2 GitHub unreadable or a usage error.

| Command   | Flags                                                                      | Does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `claim`   | `--ttl-minutes` (5 to 720, default 120)                                    | Claims or renews as above. A win puts the label `in-progress` on the issue and prints `claim: run <run> holds issue #<n> until <ISO time>`; a refusal or a loss exits 1.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `release` |                                                                            | Deletes every claim comment of the run, none being no failure.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `state`   | `--branch`, `--pr`, `--last-step`, `--next-step`, `--brief` (all optional) | Refuses (exit 1) unless the run holds the issue with more than the margin left; otherwise edits the one state comment (posting it only where there is none) and prints the state as JSON. A flag left out keeps its value.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `fail`    | `--tried <text>`                                                           | Same check; appends a failure to the state (not again where the last failure is this run's with the same text and was written less than 10 minutes ago: an earlier call wrote it and its answer never came; the same text later counts as a new failure). The first prints `fail: recorded`. The second parks the issue in this order: `ready-for-human` goes on, the state is saved with the second failure, `in-progress` goes off, the owner is assigned, and the run's claims go (last), so a crash leaves a task that a repeated call completes (a task is parked while it carries the label and its state holds two failures), and it prints `fail: parked`. Run again on a parked issue it appends no failure and does the steps again, also for the run of the last failure whose claims are gone, where no other run holds the issue and `ready-for-human` is still on: with the label off the owner handed the task back, and the call is refused and puts nothing back. |
| `queue`   |                                                                            | Prints one JSON object of the open issues (pull requests left out), see below. Exit 0.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

```sh
npm run -s claim --workspace=@microeinhundert/agent-kit -- --repository owner/name --issue 12 --run "$RUN_ID" --ttl-minutes 120
npm run -s queue --workspace=@microeinhundert/agent-kit -- --repository owner/name
```

### Comment formats

- **Claim**: first line `<!-- agent-kit:claim {"attempt":"<id>","run":"<run>","ttlMinutes":<n>} -->`, then a line that names the run and the minutes. The `attempt` key is optional, so older comments still decode.
- **State**: first line `<!-- agent-kit:state <json> -->` with `{ branch?, pullRequest?, lastStep?, nextStep?, brief?, failures: [{ at, run, tried }], updatedAt, updatedBy }` (older comments may carry a `parked` flag: no decision reads it, a hand-back clears it and the readable line shows a legacy `true`), then the same state as a readable list (and a "Failures" list where there are any). One per issue: where several are listed the lowest id is the state and the next write deletes the others.

The JSON is written with `>` as `\u003e`, so a text holding `-->` cannot close the HTML comment early; JSON reads it back unchanged.

### `queue`

`{ "status": "paused", "pausedBy": [<numbers>] }` and nothing else where any open issue has the label `agent-pause`. Otherwise `{ "status": "open", "inProgress": […], "untriaged": […], "ready": […], "waitingForOwner": […] }`, each issue in the first list that takes it: `waitingForOwner` (`ready-for-human` or `needs-info`), `inProgress` (`in-progress`; with its `state` and its `claim` `{ holder, until }`, each `null` where there is none or the claim ran out), `ready` (`ready-for-agent`), `untriaged` (filed by hand by the owner, that is with no GitHub App, or labelled `needs-triage`; not assigned to the owner and not `wontfix`). Any other issue is left out. An entry is `{ number, title, labels, byOwner, priority }`, and a list is ordered `priority` first, then the owner's hand-filed issues, then by number.

## Limits

- **Three assumptions of the claim protocol are stated, not proven**: a listing made after the settle delay shows every claim with a lower id than the run's own; a state write lands within the margin of the look at the clock; and the clock of a run agrees with GitHub's within the margin. A skew beyond the margin can let a state write land for a run that no longer holds the issue.
- **The claim commands need a token of the repository owner's account.** With a token whose comments another account authors (the `GITHUB_TOKEN` of a workflow, an organization's repository), no claim ever counts.
- **A parking that crashed half way can park again.** If the second `fail` stopped after the label went on while the run's claims are still live, and the owner takes `ready-for-human` off before they expire, a repeated `fail` call of that run parks the task again.
- **The write commands are tested against an in-memory repository**, not through the real process against GitHub.

## Development

Contributor notes, including what the owner must approve in this package, are in [`AGENTS.md`](AGENTS.md).
