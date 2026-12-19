# Gates

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** a [**gate**](../../../GLOSSARY.md#language) is a named check a repository must pass, such as its tests. `harness-kit gate run` runs one under a time limit and, when it must run alone, under a lock per repository; it writes a one-line record that `gate await` waits for. The lock's design is model-checked.

## Gates are resolved from the project, run under a lock and awaited

![A gate run under the repository's lock: take the lock or wait behind its holder, run the command in a process group of its own, write the one-line record, release the lock; gate await reads the record](diagrams/gate-run.svg)

`src/features/gate/` holds P18: the checks a repository must pass (test, lint, …), what runs them and how an agent waits for one.

- **`harness-kit gates resolve [--json]`** prints the gates of the repository the session works in, one command line per line (`--json`: one array of `{name, run, exclusive, timeout}`): the project's own `gates`, else its kind's default (resolved as in #652), then each `gates.derived` rule of the configuration whose `when.file` (relative to the repository root) is JSON holding a value that is neither `null` nor `false` at the keys `when.path`, unless a gate before it runs the same command line. A gate is written as a command line or as `{ name, run, exclusive?, timeout? }` (`GateEntrySchema`); a bare command line is named after itself (`bin/rspec` → `bin-rspec`). A repository the catalog does not list, a deprecated project, a project without gates or a source that cannot tell exit 1, a configuration that cannot be used 2, each naming the problem.
- **`harness-kit gate run NAME [--exclusive] [--timeout S] -- CMD…`** runs `CMD` in the working folder under a time limit (3600 seconds by default; it covers waiting for the lock) and writes a one-line finish record. Its first line names the run's log and record before it queues or starts. The command runs through `sh` in a process group of its own, with no standard input and its output in the log; its shell writes the group's id to the run's `.group` file before the command starts. A time limit or a stop of the runner sends a TERM to the whole group, then a KILL after 2 seconds, and a child the command left running in its group is stopped the same way once the command ends.

  | Record               | Exit  |
  | -------------------- | ----- |
  | `exited N`           | N     |
  | `died (signal N)`    | 128+N |
  | `stopped (signal N)` | 128+N |
  | `timeout`            | 124   |
  | `timeout (queued)`   | 124   |

  Node's runtime interrupts the program alike for `SIGINT` and `SIGTERM`, so a stopped runner records `stopped (signal 15)` and exits 143 for both; a `SIGHUP` or `SIGKILL` ends it without a record. A bad name (letters, digits, `.`, `_`, `-`), a `--timeout` that is no whole number of seconds above 0 without a leading zero, or no command exits 2. The exit codes leave the program through Effect's own markers (`CommandExited` with `Runtime.errorExitCode`, an interruption annotated with `Runtime.InterruptExitCode`), which `failClosedTeardown` honours; no hook names one, so a hook still exits 0 or 2.

- **The lock** (`--exclusive`): one per repository root, the toplevel of the working copy the run's folder lies in (else that folder), so a subfolder queues behind its repository and another working copy does not.
  - It is a symbolic link in `locks/` named after the root's SHA-256 digest that names the holding run, created atomically.
  - A run that finds it held prints `queued behind <run id>` once and looks again every poll; the lock counts as stale only when both the holder's runner (the process id its run id ends in) and its command's process group are dead, so a runner killed while its command runs on still holds it.
  - A stale lock is removed under a mutex (`<lock>.clearing`) after a second look at the holder; a mutex older than 10 seconds was left by a killed clearer and is broken.
  - A lock whose holder cannot be read (an entry that is no link, or a link that names no run) is waited on like a held one, a poll at a time up to the run's deadline, and removed under the same mutex only once it is still unreadable on a later look and has stood (by its modification time) for 10 seconds, since a live holder may name itself in a form the kit does not read.
  - A run releases the lock once its command's group is gone.
- **`harness-kit gate await RECORD [--for S]`** takes a record's path or a run id (as a `queued behind` line names it, with or without `.exit`) and waits up to `--for` seconds (540 by default, inside one tool call): it exits as the run did, 75 while the run still goes on, 125 when its runner ended without a record (naming the process group its command still runs as, if any) or for a record the kit did not write, and 2 for a run that was never started. A dead runner's record is read once more before the run counts as lost.
- **The store**: each run's files (`<name>.<UTC time to the millisecond>.<runner pid>.{pid,group,log,exit}`, written atomically) live in `runs/` and the locks in `locks/` below `HARNESS_KIT_GATE_DIR`, else `$TMPDIR/harness-kit-<uid>/gates/`, folders kept owner-only as the session state's are.
  - Each `gate run` first sweeps the store (`sweepRuns`): it removes the files of at most 32 finished runs (those with their `.exit` record) that nothing wrote for 14 days and no lock names; a run without its record, still going or killed, is never removed.
  - The sweep looks at the finish record of every finished run and at a run's other files only once its record is that old, runs under a two-second limit, and one that fails, dies or runs out of time is logged at the debug level (`gate_runs_swept`, `sweepWithinDeadline`) and dropped, so it never stops a run nor holds one up.
  - `HARNESS_KIT_GATE_POLL_MILLIS` sets how often waiting runs and awaits look (5000 by default).
  - These two variables stand for the spec's `gate_runner.state_dir` and `poll_s`, since `gate run` and `gate await` work without a configuration.
- **The model** `tooling/models/GateLock.tla` checks the lock, its staleness and await with `everystate` for three exclusive runs and two killed runners: `GateLock.cfg` (the kit's design) keeps both promises, at most one run's command group alive at a time and "ended without a record" only for a run that will never have one; `GateLockPidOnly.cfg` (stale once the runner died) and `GateLockNoMutex.cfg` (clearing without the mutex and second look) run two commands at once, and `GateLockAwait.cfg` (no second look at the record) calls a finished run lost.
  - `tests/features/gate/lib/gate-lock.model.test.ts` runs all four; run one by hand with `npx everystate -config "$PWD/GateLock.cfg" "$PWD/GateLock.tla"` in that folder.
  - Not modelled: a lock entry no run wrote (an unreadable holder), a runner killed between starting its command and the command writing its group id, a process id reused by another process of the same user (which only keeps a lock longer), and how long a run waits.
  - Last confirmed against the code with the commit that adds it (#663).

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                                  | Where                         |
| ------------------------------------- | ----------------------------- |
| Resolving, running and awaiting gates | `src/features/gate/`          |
| The model of the lock                 | `tooling/models/GateLock.tla` |
| The tests                             | `tests/features/gate/`        |

### Files named on this page

| Symbol                                                          | File                                     |
| --------------------------------------------------------------- | ---------------------------------------- |
| `harness-kit gates resolve [--json]`                            | `src/features/gate/lib/gates-resolve.ts` |
| `GateEntrySchema`                                               | `src/features/gate/model/gate.ts`        |
| `harness-kit gate run NAME [--exclusive] [--timeout S] -- CMD…` | `src/features/gate/lib/gate-run.ts`      |
| `--exclusive`                                                   | `src/features/gate/lib/gate-lock.ts`     |
| `harness-kit gate await RECORD [--for S]`                       | `src/features/gate/lib/gate-await.ts`    |
