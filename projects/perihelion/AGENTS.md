# Perihelion: agent instructions

Perihelion rebuilds, with Unreal Engine 5.9's own systems on the Mac, the concert stage a three.js study designs, and plays it from the browser ([`README.md`](README.md)). These instructions add to the root [`AGENTS.md`](../../AGENTS.md), and build on the engine's template for agents (`<Engine>/Engine/Extras/AgentTools/ProjectTemplate/AGENTS.md`) with this Mac's paths. The C++, C# and HLSL follow [`CONVENTIONS.md`](CONVENTIONS.md); the words follow [`GLOSSARY.md`](GLOSSARY.md).

`<Engine>` below is the engine root: `$UNREAL_ENGINE_ROOT`, or the launcher's `/Users/Shared/Epic Games/UE_5.9`. `<Stage>` is `projects/perihelion/apps/stage`, the workspace `@microeinhundert/perihelion-stage`, which holds `Perihelion.uproject`.

## Rebuilding from the design reference

The three.js study `<Stage>/reference/Perihelion.html` and its reference frames are the stage's design reference, and the stage is rebuilt with the engine's own system for each job (ADR 0038):

- **Read it for what a thing is**: where it stands, its size, shape, finish and colour, how the show moves it, how each View sees it. The numbers live in the design sheet of [`docs/rebuild-plan.md`](docs/rebuild-plan.md), in the stage plan's frame; a number missing there is read from the reference (or sampled by running its score) and added there first.
- **Build it the engine's way**: Geometry Script for meshes, material graphs for surfaces, spot lights in volumetric fog for beams, Niagara for haze, dust, jets and pyro, cine cameras and the post-process volume for the image, `FRandomStream` for variety ([`CONVENTIONS.md`](CONVENTIONS.md#building-with-the-engine)).
- **The test**: reading the reference to learn how it computes something, in order to write the same computation, is the moment to stop and decide how Unreal produces that result instead.
- **Prove it by design facts and by eye**: Specs assert the design sheet's numbers with tolerances a viewer could see, and captures are set beside the reference frames of the same Shot ([`docs/comparison.md`](docs/comparison.md)).

## Where things are

- `<Stage>/Source/`: the runtime module `Perihelion` and the editor module `PerihelionEditor` with the Generator; `Shaders/` the HLSL; `Config/Default*.ini` the settings, decided in the ADRs (`docs/adr/`, from 0033).
- `<Stage>/Content/` is a build product of `npm run unreal:generate` and is git-ignored (ADR 0034): a change to an asset is a change to the Generator's C++. Never save an asset from the editor, and never edit one as text.
- `<Stage>/src/`: the workspace's Effect command line, which every `unreal:*` script runs. A new kind of engine run is a builder in `src/shared/model/engine-runs.ts`, a command in `src/app/cli/` and an `unreal:<name>` script.
- The logs are not in `<Stage>/Saved/Logs/` on the Mac: a run of the editor, a commandlet or the tests writes `~/Library/Logs/Unreal Engine/PerihelionEditor/Perihelion.log`, a `-game` run (`unreal:game`, `unreal:capture`) `~/Library/Logs/Perihelion/Perihelion.log`, each with the result file of an agent-mode run beside it (`UnrealEditor-Cmd-<pid>.result.json` for a commandlet or the tests, `UnrealEditor-<pid>.result.json` for a `-game` run) and the logs of earlier runs as `Perihelion-backup-<time>.log`. `<Stage>/Saved/Agent/`: the captures; `<Stage>/Saved/Automation/Report/`: the report of the last `unreal:test`; `<Stage>/Saved/Mcp/`: the record of the last `unreal:mcp -- --call`.
- [`docs/research/unreal-5.9-on-apple-silicon.md`](docs/research/unreal-5.9-on-apple-silicon.md): what holds for Unreal 5.9 on this Mac, with its sources, and the open questions only a running editor answers. Read it before changing the renderer settings, Remote Control or a command line.

## Engine runs

Run the engine through the workspace's scripts (`npm run unreal:<command> --workspace=@microeinhundert/perihelion-stage`, or `npm run unreal:<command>` in `<Stage>`): they check Xcode and its Metal toolchain first and fail with the command that fixes what is missing, and they pass agent mode and the time limits below. `--help` after `--` lists each command's flags.

- **Build only as far as the change needs.** `npm run unreal:build` builds everything; for a narrower check run UnrealBuildTool itself: `"<Engine>/Engine/Build/BatchFiles/Mac/Build.sh" PerihelionEditor Mac Development -Project=<absolute path of Perihelion.uproject>` with `-SingleFile=<path of a .cpp>` (after one full build) or `-Module=<Module> -NoLink`, and for a `.Build.cs`, `.Target.cs` or `.uproject` change `"<Engine>/Engine/Build/BatchFiles/RunUBT.sh" … -Mode=JsonExport -OutputFile=<json>`. Close the editor before a build that relinks its modules (Live Coding is Windows-only), and run one UnrealBuildTool at a time.
- **Agent mode always.** Every unattended run passes `-AgentMode` (no dialogs, crashes become exit codes, a result file) with `-ExitTimeout=<s>` (exit 124) and `-NoProgressTimeout=<s>` (exit 125), as the scripts do. Exit codes: 0 ok, 1 error, 3 fatal or crash, 124 timeout, 125 no progress, 126 hang, 130 killed.
- **A zero exit is not success.** Read `reason` and the error counts in the run's result file (the log folders above; `unreal:generate` does, and fails with `EngineRunUnclean` on a reason other than `ok` or any logged error), and digest a log with `"<Engine>/Engine/Binaries/ThirdParty/Python3/3.13/Mac/bin/python3" -I "<Engine>/Engine/Extras/AgentTools/ue_log_digest.py" "<log>"`. Every run of 5.9.0 logs about 16 `Condition failed` errors of the engine's own; compare against a run before the change. On the Mac the engine ignores the exit code a run asks for (`RequestExitWithStatus`), so `unreal:test` takes its verdict from the report the tests write, never from the exit code.
- **Generate only what changed.** `npm run unreal:generate -- --only Materials,Map` runs only those steps of the Generator (`-Only=` of the commandlet; ShowCollection, Textures, Materials, Meshes, Crowd, Map and the steps a package registers).
- **No SDK check of other platforms.** The unattended runs (`unreal:generate`, `unreal:test`, `unreal:game`, `unreal:capture`) set `UE_SKIP_UBT_SDK_SETUP=1`, which keeps the engine from starting UnrealBuildTool to check every platform's SDK and printing "Unable to find required SDK version" for Win64, Linux and Wasm; `unreal:editor` keeps the check, and its lines there are noise, not a failure.
- **Only the loopback address.** The scripts pass `-notraceserver`, which keeps Insights' trace server (every interface, 1981 and 1989) from starting; pass it on a direct engine command too. `Config/DefaultEngine.ini` keeps the shared Zen cache server (`~/Library/Application Support/Epic/UnrealEngine/Common/Zen/Data`) on the loopback address. The trace control port `*:1985` of the launcher build cannot be closed (ADR 0037).
- **One run, other settings.** Override a setting for one run with `-ini:Engine:[Section]:Key=Value` on a direct engine command (`<Engine>/Engine/Binaries/Mac/UnrealEditor-Cmd` headless, `<Engine>/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor` with a window) rather than editing `Config/`. A `-game` run prints nothing to the terminal without `-stdout`.
- **Look before claiming.** A claim about how the stage looks or how fast it runs rests on a capture: `npm run unreal:capture -- --name <name> --perf 20` writes `Saved/Agent/<name>.png`, its `.json` and the frame times in `<name>.perf.json`. The engine's `<Engine>/Engine/Extras/AgentTools/look/` compares two images. The view is the stage's cine camera at the View the command line names (`-PerihelionView=`), which the mouse cannot turn. A direct `-game` command that names a map (`Perihelion.uproject /Game/Maps/Stage -game …`) writes its captures and `-csvGpuStats` profiles to `~/Library/Application Support/Epic/UnrealEngine/5.9/Saved/` instead. GPU times on the M2 Max vary by up to two times between runs minutes apart, all passes alike: compare variants within one sitting, alternate them, and read the per-pass medians of `-csvGpuStats` beside the frame times.
- **Show what Remote Control changed.** A capture with `-RCWebControlEnable -AgentCapture=<name> -AgentCaptureFrames=<frames>` on a direct `-game` command leaves the frames' time to send Remote Control requests before the frame is written.

The engine's skills cover these runs in depth; read the one that fits by its path, and take its commands with the Mac paths above (some of their examples are for Windows):

- `<Engine>/Engine/Extras/AgentTools/Skills/unreal-build-diagnosis/SKILL.md`: building C++ with the cheapest check that decides, and a failed compile, link or UnrealBuildTool run.
- `<Engine>/Engine/Extras/AgentTools/Skills/unreal-headless-run/SKILL.md`: a commandlet, the game or the editor run unattended, a hang, a dialog or a run that exits 0 and did nothing.
- `<Engine>/Engine/Extras/AgentTools/Skills/unreal-log-triage/SKILL.md`: the cause in a log, a crash or a failed run.

## Remote Control

The game (`npm run unreal:game`) serves Remote Control on `127.0.0.1:30010` (HTTP) and `127.0.0.1:30020` (WebSocket); `curl http://127.0.0.1:30010/remote/info` lists its routes. The Director drives the stage by calling the stage actor's functions (`PerihelionStage`, `/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage`), each with one struct as `Command`; [`docs/remote-control.md`](docs/remote-control.md) is their reference, with real requests and answers:

```sh
curl -X PUT http://127.0.0.1:30010/remote/object/call -H 'Content-Type: application/json' \
  --data '{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"GetState","parameters":{}}'
```

Remote Control calls the stage actor's own nine functions and reads its state, and answers 403 to anything else, to a property write and to a command with a field it does not take or a number outside its range, naming the field (ADR 0037, `Source/Perihelion/Private/Stage/RemoteControlGuard.h`).

- **Through the client.** `npm run unreal:remote -- get-state` prints the stage's state as JSON, `-- set-view --view crane`, `-- set-transport --time 16.25` and `-- cue` drive the stage actor, and `-- get-property --object <path> --property <name>` reads the stage actor's state (`Seconds`, `View`, `ControlSource`; the guard refuses every other read and `-- set-property`); code reaches the same through `@microeinhundert/perihelion-remote-control` (`packages/remote-control/`), whose `src/shared/model/stage-object.ts` names the actor (`PerihelionStage`) and its object path and whose `src/shared/api/stage-wire.ts` holds the field names of the C++ structs.
- **Place a capture.** `npm run unreal:capture -- --view crane --time 16.25 --name crane_16.25s` holds the View and moment (`-PerihelionView=Crane -PerihelionTime=16.25 -PerihelionPaused`), and fails with `CaptureIncomplete` when the engine exits without writing every file.
- **Compare with the design reference.** `npm run reference:capture` and `npm run reference:bench` capture and measure `reference/Perihelion.html` in Chrome into `<Stage>/Saved/Reference/`; `npm run compare:frames` sets each reference frame beside the capture of the same name (`<view>_<seconds>s`); [`docs/comparison.md`](docs/comparison.md) records the results.

## The editor and its MCP server

`npm run unreal:editor` opens the stage in the editor with Epic's Unreal MCP plugin serving its tools on `http://127.0.0.1:8111/mcp` (ADR 0037); the first start compiles shaders for minutes, and the server answers about 70 s after a start with warm caches. `npm run unreal:mcp` waits for the server and lists its toolsets.

- **Through the session's MCP server first.** When the session has the `unreal-editor` MCP server attached, use its four tools: `list_toolsets`, `describe_toolsets` (`{"toolset_names": ["<toolset>"]}`) and `describe_tools` (`{"tool_names": ["<toolset>.<tool>"]}`) to find a tool, then `call_tool` to run it, with the toolset and the bare tool name apart (a dotted `tool_name` without `toolset_name` is not found). Otherwise call a tool with `npm run unreal:mcp -- --call <tool> --arguments '<json object>'`, which runs the engine's own client (`mcp_smoke.py live`) and prints what the call answered (each text cut at 500 characters by the client, an image as `image`).
- **The toolsets to start from** (142 in all; some descriptions are in the editor's language):
  - Level and actors: `{"toolset_name": "EditorToolset.LevelToolset", "tool_name": "GetCurrentLevel", "arguments": {}}` answers `/Game/Maps/Stage`; `FindActors` with `{"filter": {"name": "Spot"}}` answers each actor with its `actorPath`.
  - Console: `Engine.ConsoleSubsystem`'s `GetCVarValue` (`{"name": "r.RayTracing"}`) and `RunConsoleCommand` (`{"command": "stat unit"}`); `Engine.LogSubsystem`'s `GetLogEntries` reads the log back.
  - Viewport: `SceneCaptureToolset`'s `CaptureActiveEditorView` with `{"mode": "Lit", "options": {"width": 1280, "height": 720}}` answers a PNG; `options` also takes `screenPercentage` and `visualizationSubMode` (such as a Nanite view).
  - Python: `PythonScriptingTools`'s `read_me` first, then `execute_python` with `{"script": {"language": "Python", "content": "unreal.SystemLibrary.get_engine_version()"}}`, which answers the value of the last expression; `print` goes to `LogPython`.
- **Retry while it starts.** During startup the tools answer "Not run: the Unreal Editor is running a slow task"; wait and call again.
- **Look, measure and try, never keep.** What a tool changes in the editor stays out of the repository: a change meant to last goes into the C++ (ADR 0034).
- **The EULA.** Data sent through the plugin is Licensed Technology under the Unreal Engine EULA; send it nothing that may not become that.

## Gates

- The workspace's gates (`fmt:check`, `lint`, `typecheck`, `test`, `test:coverage`) need no engine and run in CI (ADR 0033); `fmt` lays out the C++ and C# with the pinned WebAssembly clang-format, never a system one, and `fmt:source` (`fmt:source:check`) does only that, for a change to `Source/` alone.
- CI cannot build the C++: a change to `Source/` or `Config/` also passes `npm run unreal:build` and `npm run unreal:test` on the Mac, and its pull request says so with their last lines.
- **Lint the C++ before committing it.** `npm run unreal:lint` runs clang-tidy over the project's translation units in the checks of `<Stage>/.clang-tidy` and fails on any finding ([`CONVENTIONS.md`](CONVENTIONS.md#the-lint)); `-- --fix` applies only the fixes that rewrite in place, and `npm run fmt:source` lays out what they wrote. It runs every translation unit to its end and names the units clang-tidy did not finish or refused to fix after the findings; it gives the build tool half an hour and clang-tidy ten minutes per unit. It needs no host-wide engine lock, so never wrap the whole run in one: it starts no `UnrealEditor`, and the build tool serialises itself with `-WaitMutex`. It needs the engine, whose build tool writes the compile database, and Homebrew's LLVM at the pinned clang-format's major version (`brew install llvm`, the person's to install), so it is not in CI: a change to `Source/` passes it on the Mac, and its pull request says so with its last line.
- Xcode's license and its Metal toolchain are the person's to install (`sudo xcodebuild -license accept`, `xcodebuild -downloadComponent metalToolchain`); until the license is accepted every `/usr/bin` developer tool fails, `git` included, so an agent reports it and stops rather than working around it.
