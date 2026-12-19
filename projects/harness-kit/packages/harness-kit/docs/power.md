# Keeping the machine awake

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** `keep-awake` holds the machine awake from a prompt to the end of the turn, with `caffeinate` or `systemd-inhibit`, and lets go when the turn ends. Each command ends by itself within an hour, so a process the kit loses track of never holds the machine awake for good.

## A turn keeps the machine awake

The constructor `keep-awake` (P20, listed in `BUILT_IN_CONSTRUCTORS`) holds the machine awake from a prompt to the stop that ends the turn: `{ "use": "keep-awake", "id": "keep-awake", "options": { "command": ["caffeinate", "-i", "-t", "3600"], "rearmOnStopBlock": true } }`, both options optional. Without `command` it starts the first installed of `caffeinate -i -t 3600` and `systemd-inhibit --what=idle … sleep 3600`, each ending by itself within an hour, so a process the kit loses track of does not hold the machine awake for good; a machine with neither is not held awake.

- **It decides nothing**: `keepAwakePolicy` allows every `UserPromptSubmit` and `Stop` and prints nothing; its work is its `afterVerdict` (`keepAwakeStep`). A prompt the other Policies let through arms the session's keep-awake process: it releases the one the session holds, starts the command and records it in the session's PID file (the session state entry `keep-awake`, written atomically), so a new prompt replaces the assertion rather than stacking. A stop releases it, or arms it again when a stop check blocked the stop, since the turn goes on, unless `rearmOnStopBlock` is `false`. Because the step waits for every stop check, a release never races a re-arm.
- **A started process is always released or recorded**: starting it and writing its record are one acquire with its release, so a process whose start time cannot be read, or whose PID file write fails or is interrupted by the Policy's timeout, is stopped again. A hook killed between spawning the process and reading its PID leaves an orphan, which the command's own time limit ends.
- **Release kills only the process the kit started**: the PID file holds the PID, the process's start time (`ps -o lstart=`) and its command line, and the process is stopped (`kill`, then `kill -KILL` after a second) only while the PID shows the same start time and command, so a PID handed since to another program, or to another session's keep-awake process, is left alive. The PID file is removed either way. It fails open, so a machine that cannot be held awake never blocks the agent.
- **The processes are a service**: `KeepAwakeProcesses` starts the command through `sh` with `nohup` and in a process group of its own (`setsid` where installed, else the job control of `set -m`, as on macOS), so it outlives the hook, and reads `ps`. Tests give a stand-in table or run `sleep`, so no test holds a machine awake.
- **The model** `tooling/models/KeepAwake.tla` checks the handover with `everystate` for two sessions, two PIDs, three hook calls each and one PID reuse: `KeepAwake.cfg` (the kit's design) keeps four promises (no release kills another process, no session holds two keep-awake processes, a turn that goes on is held awake, an ended turn holds none); `KeepAwakeCommand.cfg` (release checks the command line only, as the reference harness does) kills another session's process, `KeepAwakeStack.cfg` (arm without release) stacks, and `KeepAwakeParallel.cfg` (a stop check re-arms beside the release, as the reference's lint hook does) leaves the continued turn without one.
  - `tests/features/power/lib/keep-awake.model.test.ts` runs all four; run one by hand with `npx everystate -config "$PWD/KeepAwake.cfg" "$PWD/KeepAwake.tla"` in that folder.
  - Not modelled: a hook killed between starting a process and recording it leaves an orphan, which the command's own time limit ends.
  - Last confirmed against the code with the commit that adds it (#664).

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What         | Where                   |
| ------------ | ----------------------- |
| `keep-awake` | `src/features/power/`   |
| The tests    | `tests/features/power/` |

### Files named on this page

| Symbol                  | File                                               |
| ----------------------- | -------------------------------------------------- |
| `BUILT_IN_CONSTRUCTORS` | `src/features/power/lib/keep-awake-constructor.ts` |
| `keepAwakePolicy`       | `src/features/power/lib/keep-awake.ts`             |
| `keepAwakeStep`         | `src/features/power/model/keep-awake.ts`           |
| `KeepAwakeProcesses`    | `src/features/power/api/keep-awake-processes.ts`   |
| its tests               | `tests/helpers/keep-awake-processes.ts`            |
