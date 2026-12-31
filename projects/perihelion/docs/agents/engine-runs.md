# Engine runs

`<Engine>` and `<Stage>` are the folders [`AGENTS.md`](../../AGENTS.md) names.

Run the engine through the stage's scripts (`npm run unreal:<command>` in `<Stage>`; `-- --help` lists the flags). They pass the switches a run needs, whose reasons stand in `packages/stage-cli/src/features/engine-runs/model/engine-runs.ts`.

## Building

- **A narrower check than `unreal:build`** is UnrealBuildTool itself: `"<Engine>/Engine/Build/BatchFiles/<System>/Build.sh" PerihelionEditor <System> Development -Project=<absolute path of Perihelion.uproject> -UBADisableRemote` (on Linux with `-NoUBA` too) with `-SingleFile=<path of a .cpp>` (after one full build) or `-Module=<Module> -NoLink`, and for a `.Build.cs`, `.Target.cs` or `.uproject` change `"<Engine>/Engine/Build/BatchFiles/RunUBT.sh" … -Mode=JsonExport -OutputFile=<json>`.
- **Close the editor** before a build that relinks its modules (Live Coding is Windows-only).
- **Change nothing under `Source/` while a build of the checkout runs**: the files it compiled before and after the edit do not match, and its errors name neither the edit nor the file.
- **"Invalidating makefile … (ispc deleted)"** in every build's log on macOS is noise: the launcher's engine for the Mac ships no ISPC compiler, and no setting of the project turns the line off.
- **One build or lint at a time across every worktree of the host** ([Local sessions](../../../../docs/agents/environments.md#local-sessions)); nothing keeps two worktrees' lint runs apart. A session that changed the C++ in a checkout with a built stage starts a lint itself when it stops, so end its turn only when no other build or lint runs.
  - **Memory.** A build starts a compiler per core, of up to 1.7 GiB each, and a lint a clang-tidy for two threads in three, of up to 1.8 GiB each, but no more than the memory holds.
  - **Disk.** A worktree in which the stage is built, generated and tested takes about 15 GiB.
- **Queue no engine run while the same checkout builds**: the run starts without the game module, asks to exit, and has hung in the engine's `AppExit` holding the line until it was ended by hand (#2520).

## Running

- **One engine run at a time**, on the host's [engine line](../../apps/stage/README.md#the-engine-line): start a script as it is, without a lock of your own around it, and read on standard error who is ahead when it waits.
  - **A direct engine command takes no turn**, so start one only while no run is on the line: `ls` of [the line's folder](../../apps/stage/README.md#the-engine-line) lists a `.ticket` per run that waits or runs, and a `.permit` beside that of the one that runs.
  - **A change to the line's code** (`packages/stage-cli/src/features/engine-line/api/engine-line.ts`, `permit-line.ts`) changes its model first, `packages/stage-cli/tooling/models/PermitLine.tla` ([everystate](../../../../docs/agents/tools.md#everystate)). Raise the number in the folder's name with any change to what the files mean. Checkouts on different versions do not queue with each other: keep their runs apart by a lock around both.
- **A direct engine command takes the switches the scripts pass** (`<Engine>/Engine/Binaries/<System>/UnrealEditor-Cmd` headless; with a window `UnrealEditor` beside it, on macOS inside `UnrealEditor.app/Contents/MacOS/`), or it listens on every interface, sends Epic usage data and crash reports, and logs in the machine's language (ADR 0037, #2491, #2698):

  ```text
  -notraceserver -culture=en -DisablePlugins=Fab
  -ini:EditorSettings:[/Script/UnrealEd.AnalyticsPrivacySettings]:bSendUsageData=False
  -ini:EditorSettings:[/Script/UnrealEd.CrashReportsPrivacySettings]:bSendUnattendedBugReports=False
  -ini:Engine:[ConsoleVariables]:HomeScreen.EnableHomeScreen=0
  ```

  - **Unattended**, it also takes `-AgentMode -ExitTimeout=<s> -NoProgressTimeout=<s>`. A `-game` run that is neither in agent mode nor a capture needs `-PerihelionWarned`, or it measures a Show that stands still behind the flash warning; `unreal:game` takes `-- --warned` for that.
  - **Another setting for one run** is `-ini:Engine:[Section]:Key=Value`, never an edit of `Config/`.
  - A `-game` run prints nothing to the terminal without `-stdout`.

- **`unreal:editor` passes none of the privacy switches**: what the editor a person opens sends is the owner's own choice, left as it is. Its lines "Unable to find required SDK version" for other platforms are noise.

## The verdict

- **A zero exit is not success.** On macOS the engine ignores the exit code a run asks for, so on both systems the scripts read the run's result file, and `unreal:test` the tests' report. For a direct command read `reason` and the error counts in the result file yourself. Exit codes: 0 ok, 1 error, 3 fatal or crash, 124 timeout, 125 no progress, 126 hang, 130 killed.
- **Every run of 5.9.0 logs about 16 `Condition failed` errors of the engine's own**: compare against a run before the change. `"<Engine>/Engine/Binaries/ThirdParty/Python3/3.13/<System>/bin/python3" -I "<Engine>/Engine/Extras/AgentTools/ue_log_digest.py" "<log>"` digests a log.
- **A crash as the engine exits** leaves the tests' verdict whole, and `unreal:test` says so on standard error, with the cause where the log still tells it: the engine writes no crash report then, and may have closed its log before. The known cause is an object of the engine's (a `UObject`, a mesh) that a Spec keeps in a member: a Spec lives until the process ends, when the engine's objects are gone, so empty the member in `AfterEach`. Fix the crash, though the tests passed.
- **The logs.** The scripts' unattended runs keep a log and a result file each in `<Stage>/Saved/Logs/Runs/`, the last 50 runs. On Linux every other run writes `<Stage>/Saved/Logs/Perihelion.log`. On macOS it writes the engine's shared logs, which every checkout's runs write to: the editor `~/Library/Logs/Unreal Engine/PerihelionEditor/Perihelion.log`, a `-game` run `~/Library/Logs/Perihelion/Perihelion.log`. An agent-mode run's result file lies beside its log.

## What needs a generate

- **A part's C++** needs only `unreal:build` before a capture: a game run builds the parts from the code as it starts.
- **A new part, or one removed**, needs `npm run unreal:generate -- --only StageMap` too. The saved map lists the parts: the game leaves out one it does not list without a word, and a run, a test run included, crashes in `UPerihelionStagePart::Assemble` on one the code no longer has, without naming the cause.
- **What the Generator writes into `Content/`** (a mesh, a material, a texture, the crowd, the performer, the map) needs `npm run unreal:generate`, with `--only` its step, before a capture shows it. `-- --list` prints the steps, and a step takes those it names as its needs before it.
- **The tests read `Content/` too**: generate before them on a fresh checkout and after a merge that changes the Generator. A generate that failed leaves the earlier `Content/` in place, so a test run after it can pass and proves nothing: generate until it ends clean, then test.

## Reports to Sentry

Only a game a person plays reports ([ADR 0044](../adr/0044-faults-are-reported-to-sentry-once-a-person-agrees.md)). To try it:

- **Never prove it against sentry.io.** Point `SENTRY_DSN` at a stand-in on `127.0.0.1` that keeps what it is sent, and read that for names, paths of the home folder and addresses.
- **Make it fail** with the engine's own commands in `-ExecCmds` of a direct `-game -nullrhi` command, in a turn on the line: `debug crash`, `debug check`, `debug ensure`. A hang is seen only after the first frame: `Perihelion.Alternate 4 1 stat none | debug sleep`.
- **Keep Epic's crash program out of it.** A crash of such a run starts `CrashReportClient`, a window that draws and names Epic's address. Run the command where it can start neither that program nor reach any address but this machine's: on macOS under `sandbox-exec` with a profile that denies both, on Linux with no network but a loopback (`unshare --user --map-current-user --keep-caps --net`, then `ip link set lo up` inside) and no display (`unset DISPLAY WAYLAND_DISPLAY`), or the game waits for that window to close.
- **A crash is sent by the next start** with `SENTRY_DSN` and the same `SENTRY_CONSENT` (a UUID, or none in both); any other start deletes what waits in `<Stage>/Saved/Sentry`.

## The engine's own skills

They cover these runs in depth, in `<Engine>/Engine/Extras/AgentTools/Skills/<skill>/SKILL.md`; take their commands with the paths above, since some examples are for Windows:

- `unreal-build-diagnosis`: a failed compile, link or UnrealBuildTool run, and the cheapest check that decides.
- `unreal-headless-run`: a commandlet, the game or the editor run unattended, a hang, a dialog or a run that exits 0 and did nothing.
- `unreal-log-triage`: the cause in a log, a crash or a failed run.
