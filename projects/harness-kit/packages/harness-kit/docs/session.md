# Session state and stop checks

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** each session keeps small records in `.git/harness-kit/<session>/`. A [**Touch**](../../../GLOSSARY.md#language) records that the session changed a branch; a stop check judges only touched branches, waits for background agents, and blocks once for each state of what it objects to.

## Each session keeps its own state, and a stop check judges only what it touched

![Where a session's state lives and every entry in it, by when it is written: at a session's start, at a turn's start, before a Bash call, after a tool call, when the turn stops, and at any hook call; the table below lists them](diagrams/session-state.svg)

Every entry the kit writes in a session's folder (a `<fingerprint>` is the first 16 hex digits of a SHA-256):

| Entry                                                                   | Written                                                                                                                 |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `toolchain/<policy id>.<tool>`                                          | by `toolchain` at a session's start, for a blocking pin on another version                                              |
| `keep-awake`                                                            | by `keep-awake` at a prompt and a blocked stop: the process it started; removed at a stop                               |
| `shell-marks/<fingerprint>`                                             | by `format-on-edit` and `shell-edits` before a `Bash` call; removed when it is read after it                            |
| `touches/<fingerprint>`                                                 | by `touchPolicy`, and whoever calls `recordTouch`: a working copy and the branch changed                                |
| `touches.<agent id>/<fingerprint>`                                      | by the same, for a call of a subagent: its own Touches, beside its session's                                            |
| `status-claims/<fingerprint>`                                           | by `status-sync` after a push or a pull request command: a branch it judges at a stop                                   |
| `missing-formatters/<fingerprint>`                                      | by `format-on-edit`, once per checkout, when it tells of a program not installed                                        |
| `stop/<policy id>`, `stop/<policy id>.<agent id>`                       | by a stop check that blocks: the state it objected to, for the main agent and for each subagent; removed when it passes |
| `stop/<policy id>.blocks`, `stop/<policy id>.<agent id>.blocks`         | by the same check: its blocks in a row, for the main agent and for each subagent                                        |
| `linters/<fingerprint>`                                                 | by `lint-on-stop` for each linter and stopping agent: what it passed or blocked on                                      |
| `stop-output/<policy id>.log`, `stop-output/<policy id>.<agent id>.log` | by `stop-command` and `lint-on-stop` while the check fails: the full output, for the main agent and for each subagent   |
| `pr-seen/<fingerprint>`                                                 | by `pull-request` at a stop: when a branch was found with a pull request                                                |
| `codegraph-stop-sync/<policy id>`                                       | by `codegraph` with `syncAtStop`: when the index was last synced                                                        |
| `debug/<time>-<event>-<n>.log`                                          | by every hook call under `HARNESS_KIT_DEBUG=1`: its log                                                                 |

Beside the sessions' folders, `session-start-checked/<policy id>` marks each check that ran for a linked worktree, for all its sessions.

`SessionState` keeps text entries per session in `.git/harness-kit/<session>/` of the session's working copy (`CLAUDE_PROJECT_DIR`, else the payload's `cwd`), which is each worktree's own git dir (ADR 0012); outside a repository in `$TMPDIR/harness-kit-<uid>/<first 16 hex digits of the folder's SHA-256>/<session>/`, a folder per user, so a `harness-kit` folder another user made in a shared `/tmp` does not stand in the way. The session id is cut to `[A-Za-z0-9_-]` and 64 characters, `shared` when nothing is left (`stateName`), so no id names a path.

Folders are kept at mode 700: they are created so, and a folder of the user's that lets its group or others in is narrowed back before it is used. Every write goes to a temporary file in the session's folder (`.atomic-write-tmp-<name>.<random>`, one file, created exclusively) and is renamed over the entry (`writeFileAtomic` of `@microeinhundert/effect-kit`); a temporary file a killed write left behind is removed by a later write into the folder once it is an hour old; every read opens the entry without following a symbolic link and checks the open file again, so a link swapped in after the check is not read through.

An entry made at most once is claimed, not read and then written: `once` creates a session's entry exclusively and answers whether this call made it, and `claim` and `isClaimed` do the same for an entry every session of a checkout shares, in the kit's folder of its git dir, so the operating system settles two calls that arrive at once. `keyed` names the entry a text identifies (the folder and the first 16 hex digits of the text's SHA-256), and `list` checks the folders above the entries once for a whole listing.

Nothing ends a session, so its state is swept by age: at every session start the hook removes the state of the other sessions beside the call's own that nothing wrote for 14 days (`SessionState.sweep`, at most 32 folders per start, under a two-second limit, after the Policies have decided). A folder is dated by the latest modification time of itself and of everything directly in it (`staleEntries`), and one whose times cannot all be read stays.

The sweep removes only folders of the user's own directly beside the session's, never the call's own session, the shared `session-start-checked/`, a file or a symbolic link, and never follows a link inside what it removes. It takes the folders one after the other. Each is dated again, and one its session wrote since the sweep's listing stays where it is; any other is renamed beside itself to `<session>.swept-<time>-<random>` and dated once more. Where it is still stale, it is renamed once more, to `<session>.removing-<time>-<random>`, and removed; only a folder of that name is ever removed with what it holds. Where its session wrote it just before the first rename, it is put back with everything in it (`putBack`). Of two sweeps at once only one takes a folder and counts its session.

Nothing a session wrote is removed by a put-back unless an entry of its name stands in the session's folder: each entry is removed only once it is there, and a folder only once it is empty. So a put-back that fails, that is stopped, or whose session's folder another sweep takes meanwhile leaves the rest where it is, under a name no session reads, and the next session start more than a minute after the folder was set aside goes on from there (a folder taken less than a minute ago is left to the sweep that took it). What an earlier sweep left goes first and counts towards the 32. An entry that cannot be moved keeps no other from its place.

Until a stopped put-back is finished, the session does not see what is still set aside, and an entry it removed itself meanwhile comes back with the rest. One case keeps the older of two entries: a session that writes the same entry twice, each time in the instant between a sweep's last look at its folder and that sweep's rename, has two folders set aside, and the one put back first wins.

The age never turns against a folder set aside: it is measured at the time in the folder's name, not at the later sweep's own. No session writes a folder set aside, and moving entries out of it only dates it later, so what was not stale when it was set aside is not stale to any later sweep, however long after, and is put back. (A name without a time, which only an older kit gave, is measured at the later sweep's.) A removal that was stopped is told by its name and finished, since it too has dated its folder anew (`readSetAsideName`).

What the sweep cannot see is a session that only reads its state in that moment, and a session that makes a new folder before its old one is put back keeps what the new one holds, with what the old one held moved into it (a name both hold, folders merged by entry, stays as the new one has it; the folders are made at mode 700, and a symbolic link, and each file on a file system that refuses hard links, is renamed after a look for the entry). A folder that cannot be removed is logged at the debug level (`session_state_folder_kept`) and the sweep goes on; a sweep that fails, dies or runs out of time is logged likewise (`session_state_swept`, `sweepWithinDeadline`) and never changes the answer. `harness-kit explain` sweeps nothing.

An entry or folder that is a symbolic link, owned by another user or of the wrong type fails with `StateEntryRefused`, whose message names the path and the `rm` that clears it; nothing is read or written through it. Owner checks need the process's user id, which Effect has no API for, so `state-entry.ts` alone may read Node's `process` global; importing `node:process` would read standard input when the bin loads.

A `$TMPDIR/harness-kit-<uid>` that another user made on purpose still refuses every session of this user that runs outside a repository: the hook fails by its fail mode, never through the other user's folder.

- **Touches**: `touchPolicy` (`PostToolUse` of `Edit`, `MultiEdit`, `NotebookEdit` and `Write`, fail mode `open`) records the working copy and branch the edited file lies in, found from its `.git` (a linked worktree's `.git` file included) without running git; a folder outside a repository or a detached `HEAD` records nothing. Each Touch is its own entry `touches/<fingerprint>`, so two hooks recording at once keep both. A `git commit` through Bash is a Touch too: `touchPolicy` also runs after `Bash` and records the working copy of each `git commit` the shell parser finds in the command (`commitFolders`, which reads the line with `gitCommands`: in a list, a pipe or behind a wrapper, after `cd` or with `git -C`, pointed at a work tree with `--work-tree` or `GIT_WORK_TREE`; a commit quoted in another command's text is none). Another Policy records a Touch with `recordTouch(call, folder)`.
- **Stop checks** (`stopCheck`) wrap a check's `judge` into the `run` of a `Stop`/`SubagentStop` Policy. A check is `{ id, judge }`: `judge(touches, input)` gets the session's Touches (never empty) and the stop (`StopInput`) and answers `Option<Objection>`, an `Objection` being `{ reason, fix, state }`, whose `state` is text that changes whenever what it objects to does; a constructor passes its entry's `id` (`make(options, id)`), so each configured check keeps its own marker.
  - The rules: a session with no Touch is allowed without judging; while the transcript shows a background agent launched (`"status":"async_launched"`) and no completion notice for it (a `<task-notification>` Claude Code queued or sent as a user message, decoded line by line, so a `<task-id>` quoted in a tool result finishes nothing), the stop is allowed without judging or marking, and judged again at the next stop; otherwise an objection blocks unless the check's own marker `stop/<policy id>` holds the SHA-256 of the objected state, and a pass removes the marker.
  - A check that has blocked three times in a row (`MAX_BLOCKS`, counted whatever the states, per agent: the main agent's in `stop/<policy id>.blocks`, each subagent's in `stop/<policy id>.<agent id>.blocks`, since a `SubagentStop` carries its session's id) gives up: the fourth objection lets the session stop with a note to the agent and the user (`systemMessage`) that it still objects, why, and that CI is where it runs until it passes; a pass removes the count too, so the check blocks again after it.
  - What an objection to a new state does after so many blocks is one pure function (`blockAnswer`), which a check that keeps its own count uses too: `lint-on-stop` counts [each linter](lint.md) apart, and answers a stop itself through `scopedStopAnswer`, the guards of a scoped stop check without its marker and its count.
  - The cap is fixed: a check that keeps objecting to new states would otherwise keep the session from ever ending.
  - `stop_hook_active` is never read, since every Stop hook shares it.
  - **A subagent is judged by itself.** Its `SubagentStop` carries its session's id and transcript, so these would judge it by the work of others: a Touch of a call with an `agent_id` is recorded as the subagent's own too, and `judge` gets those alone (`subagentTouches`), while the main agent's stop gets all of the session's. Its running background agents are read from its own transcript (`agent_transcript_path`, `stoppingTranscript`), since the session's shows a subagent that ran in the background as still running at its own stop. Its marker carries its id, so what one agent was let go with still blocks another.
  - A held subagent is told to give its whole report again: Claude Code hands its caller the last message only.
- **A stop check that may run without a Touch** (`scopedStopCheck`) is `{ id, judge, when, changed }`: its `judge` takes the Touches, which may be none, and `when` (`StopWhenSchema`: `touched` by default, `changed`, `always`) says when it runs. `touched` is `stopCheck`'s rule; `changed` also runs it when `changed(input)` finds a changed file (what `git status` shows, read as `git diff --name-only --relative -z`, with `--cached`, and `git ls-files --others --exclude-standard -z`, which also work before a first commit and give each name as it is: `statusFiles`); `always` runs it at every stop. The other rules of `stopCheck` stay: running background agents defer it, it blocks once per state and gives up after three blocks in a row.
  - `references`, `stop-command` and `lint-on-stop` take `when` as an option, the last through `scopedStopAnswer`.
  - `stop-command` counts only the changed files `whenChanged` covers, and `lint-on-stop` those a linter takes; under `always` both still run a command only when such a file changed since their diff base.
- **The model** `tooling/models/StopOncePerState.tla` checks these rules with `everystate` for two checks, three states and four stops: `StopOncePerState.cfg` (the kit's design) keeps both promises, no check's objection swallowed and an idle agent blocked at most once in a row; `StopOncePerStateFlag.cfg` (trusting `stop_hook_active`) loses an objection after another check blocked, and `StopOncePerStateNoGuard.cfg` blocks an idle agent forever. `tests/features/session/lib/stop-check.model.test.ts` runs all three; run one by hand with `npx everystate -config "$PWD/StopOncePerState.cfg" "$PWD/StopOncePerState.tla"` in that folder. Last confirmed against the code with the commit that adds it (#649).

![How a stop check judges a stop: a session without a Touch stops unjudged, a running background agent defers the judgement, and an objection blocks only once for each state and at most three times in a row](diagrams/stop-check.svg)

## Two stop checks: a command scoped to the change, and saved work

A third, `lint-on-stop`, has [a page of its own](lint.md); it shares what `stop-command` knows of a change (`src/features/scoped-check/`: the diff base, the changed files, the output limits, the log). Both here are constructors listed in `BUILT_IN_CONSTRUCTORS`, built on `stopCheck`, so each judges only a session with a Touch, waits for running background agents, blocks once per state and gives up after three blocks in a row. `work-saved` runs on `Stop` only. A block keeps the turn going, which the keep-awake Policy's `afterVerdict` answers by arming again.

**`stop-command` and `lint-on-stop` also hold a subagent** of a type their option `subagentTypes` names (`SubagentTypesSchema`, exact names, none by default). Both take it from `src/features/scoped-check/`:

- `SubagentStop` is an event of the Policy only where the option names a type (`heldStopMatchers`), so `settings sync` writes no hook for it otherwise. Claude Code calls the hook at the end of every subagent, and one of another type is let go before the rule's module loads (`heldStopGate`).
- **Where**: in the counterpart of the Policy's folder in the working copy the subagent ends in (`inStoppingCheckout`). The Policy's folder comes from `CLAUDE_PROJECT_DIR`, which stays the session's, while the payload's `cwd` is the worktree of an agent with `isolation: worktree`. A subagent that ends in another repository, or in none, is let go.
- **What**: only for a Touch of the subagent's own in that working copy, or by `when`. `session-start` reads the subagent's own transcript, so the commits it answers for begin where it started.
- The records of `lint-on-stop` and the output log are kept for each agent, since subagents may end at the same time.
- What it cannot tell: in a working copy a subagent shares, git shows the uncommitted changes of every agent and the commits made meanwhile, so it is judged by these too. A change it made by path in another working copy is not checked. Under `claude -p` a subagent may end while an agent it launched still runs, and has no later stop to be judged at.
- It takes the subagent's time, and so its parent's.

- **`stop-command`** (P11): `{ "use": "stop-command", "id": "lint", "options": { "run": "npx turbo run lint --filter=...[{diff_base}]", "whenChanged": ["apps/**", "packages/**"], "diffBase": ["session-start", { "mergeBase": "origin/main" }], "fallbackRun": "npm run lint", "require": { "file": "node_modules/.bin/turbo", "hint": "npm ci" }, "envSetup": "source \"$NVM_DIR/nvm.sh\" && nvm use", "retryOnExit": [130, 143], "output": { "maxLines": 120, "maxLineChars": 300 } } }`, only `run` required (`StopCommandOptionsSchema`).
  - It works in the Policy's root (`PolicyRoot`, so a `stack` entry runs where its stack is).
  - The diff base is the first of `diffBase` that git finds (default `session-start`): `session-start` is the last commit of `HEAD` before the first timestamp in the first 50 lines of the transcript (one that does not read as a date falls through), `{ mergeBase }` the fork point from a ref, `{ ref }` a commit.
  - Changed means committed since the base, plus uncommitted, plus untracked (`git diff --name-only --relative -z` and `git ls-files --others --exclude-standard -z`), matched against `whenChanged` (globs relative to the root); nothing covered changed passes without running.
  - With no base found it runs `fallbackRun` on the whole tree, or without one judges the changes since `HEAD`.
  - A missing `require.file` blocks with its `hint`; otherwise `bash -c` runs `envSetup` and then the command (`{diff_base}` replaced by the base commit) with standard error joined to standard output, once more after an exit code of `retryOnExit`. The command is judged when it exits, though a daemon it left running holds its output open.
  - A failure blocks with its output shortened (`limitOutput`: blank lines around it left out, lines cut at `maxLineChars`, at most `maxLines`; what a tool's lines mean only [a linter](lint.md) knows) and names the full output, kept in the session state entry `stop-output/<id>.log`; an exit of `retryOnExit` on the retry too blocks as interrupted, naming the command to run by hand.
  - Its command has the time of the entry, 5 minutes by default, less what the check keeps to answer (`commandsTime`). One that has not ended then is stopped, and the block names the command and how long it had; where the entry fails open, the turn ends and `policy_failed_open` says the same.
  - It fails closed: a git that cannot read the root blocks the stop with the problem.
- **`work-saved`** (P12): `{ "use": "work-saved", "id": "work-saved", "options": { "protectedBranches": ["main"], "require": ["committed", "pushed"], "skipStates": ["merge", "rebase", "cherry-pick", "revert"], "remote": "origin" } }`
  - Every option is optional with these defaults, except that `protectedBranches` defaults to the repository's default branch, which `<remote>/HEAD` names (else `main`), read once per repository for a stop through `sharedBranches`.
  - For each touched branch, it skips a protected branch (globs) and a deploy branch of the repository's project (`deploy_branches`, through `ProjectResolver`), and a checked-out branch while its git dir shows a merge, rebase, cherry-pick or revert in progress; otherwise git counts the changed and untracked files (`git status --porcelain`, only for the branch that is checked out) and the commits the upstream lacks, or with no upstream that no remote has (`branchStatus`).
  - A branch that owes work blocks: `Commit the N changed file(s)…`, `Push: git push` (`git push -u origin HEAD` for a branch never pushed), and to do both without asking or say in the hand-off why the work stays local.
    - A command the kit prints to be run holds each name it did not write (a branch, a remote, a path) as one word of the shell, in single quotes where a character of it is syntax (`shellWord`): git takes `$(…)`, a backtick or `;` in a branch name, and another person may have chosen it. A `=` is syntax only in the first word of a command, where it assigns a variable (`shellProgram`), and at the start of a word for zsh, so `--max-warnings=0` stands bare. Every new message with a command does the same, and puts the command in a span with `commandSpan`, which changes no character of it.
    - A push or merge that names a branch names it in full, on both sides (`refs/heads/<name>:refs/heads/<name>`, `refs/remotes/<remote>/<name>`; `printedPush` and `printedMerge`), whatever the name: git reads `@`, `tag`, `heads/main`, `v1` beside a tag of that name and a leading `-` or `+` as something else than the branch.
    - A name with a character that would not arrive (a control character, a line or paragraph separator, a mark of direction, a character of no width other than the two joiners) gets no command: the message says so in words and what to do without the name, such as checking the branch out and pushing `HEAD`. In a sentence such a character stands as `�` (`shownName`, `codeSpan`), in every message of the kit that shows a branch, a path or a name of the forge or the tracker (but those of `main-checkout-paths` and `main-checkout-commands`, which show a path as it is), so a line feed in one adds no line; a text of several lines from there keeps its lines (`shownLines`).
    - A `remote` that is empty, starts with `-` or holds such a character is refused where the configuration is decoded (`RemoteNameSchema`), since no quoting keeps git from reading a leading dash as an option.
  - Where git gives no count of the commits (it refuses, runs out of time, or prints something else, as a wrapper of that name may), the branch blocks with ``Cannot tell whether `<branch>`'s commits are pushed: <git's words>`` beside what else is owed. Where `require` leaves `pushed` out, git is asked for no count.
    - Git's words are one line without the characters that would not arrive, of 500 characters at most, with `[…]` where any was left out (`printedLine`), and so is the command before them, on its own (`printedReadFailure`), so what a command prints can neither fill the agent's context nor add a line that reads as the kit's own.
  - The state is each branch's root, name, head, unpushed count (or git's words) and changed files.
  - It fails open.

Git runs through the working-copy reads of `@microeinhundert/git` (`gitRun`, `gitText`, `gitFind`, `changedPaths`), 10 seconds per command (`GIT_READ_DEADLINE`) and with `GIT_OPTIONAL_LOCKS=0`, so a status never writes the index another git holds; a git that cannot run fails with its `GitFailed`.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                                                                | Where                        |
| ------------------------------------------------------------------- | ---------------------------- |
| Session state, Touches and stop checks                              | `src/features/session/`      |
| A stop check's diff base, changed files, output limits and kept log | `src/features/scoped-check/` |
| `stop-command`                                                      | `src/features/stop-command/` |
| `work-saved`                                                        | `src/features/work-saved/`   |
| The tests                                                           | `tests/features/session/`    |

### Files named on this page

| Symbol                | File                                                      |
| --------------------- | --------------------------------------------------------- |
| `SessionState`        | `src/features/session/api/session-state.ts`               |
| `process`             | `vite.config.ts`                                          |
| `touchPolicy`         | `src/features/session/lib/touches.ts`                     |
| `sweepSessions`       | `src/features/session/api/state-sweep.ts`                 |
| `staleEntries`        | `src/features/session/model/stale-entries.ts`             |
| `putBack`             | `src/features/session/api/state-put-back.ts`              |
| `readSetAsideName`    | `src/features/session/model/set-aside-name.ts`            |
| `sweepWithinDeadline` | `src/shared/lib/bounded-sweep.ts`                         |
| `commitFolders`       | `src/features/session/model/commit-places.ts`             |
| `stopCheck`           | `src/features/session/lib/stop-check.ts`                  |
| `scopedStopAnswer`    | `src/features/session/lib/stop-check.ts`                  |
| `stoppingTranscript`  | `src/features/session/lib/stop-check.ts`                  |
| `subagentTouches`     | `src/features/session/lib/touches.ts`                     |
| `SubagentTypesSchema` | `src/features/scoped-check/model/scoped-check-options.ts` |
| `heldStopMatchers`    | `src/features/scoped-check/model/held-subagents.ts`       |
| `heldStopGate`        | `src/features/scoped-check/model/held-subagents.ts`       |
| `inStoppingCheckout`  | `src/features/scoped-check/lib/stopping-checkout.ts`      |
| `blockAnswer`         | `src/features/session/model/stop-blocks.ts`               |
| `stop-command`        | `src/features/stop-command/`                              |
| `whenChanged`         | `src/shared/model/glob-match.ts`                          |
| `scopedStopCheck`     | `src/features/session/lib/stop-check.ts`                  |
| `StopWhenSchema`      | `src/features/session/model/stop-when.ts`                 |
| `statusFiles`         | `src/features/scoped-check/api/change-scope.ts`           |
| `limitOutput`         | `src/features/scoped-check/model/output-limit.ts`         |
| `work-saved`          | `src/features/work-saved/`                                |
| `sharedBranches`      | `src/features/git/lib/git-facts.ts`                       |
| `branchStatus`        | `src/features/work-saved/api/branch-status.ts`            |
| `printedLine`         | `src/shared/model/printed-text.ts`                        |
| `shellWord`           | `src/shared/model/printed-text.ts`                        |
| `shellProgram`        | `src/shared/model/printed-text.ts`                        |
| `gitText`             | `packages/git/src/shared/lib/git-run.ts`                  |
