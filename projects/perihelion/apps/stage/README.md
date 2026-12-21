# @microeinhundert/perihelion-stage

The Unreal Engine 5.9 project of Perihelion's stage (`Perihelion.uproject`) and the command line that builds, generates, tests, runs and drives it on a Mac, and compares it with the three.js study it is designed from. It is private.

## Usage

It needs, on an Apple silicon Mac:

- **Unreal Engine 5.9**, installed by the Epic Games Launcher to `/Users/Shared/Epic Games/UE_5.9`, or anywhere `UNREAL_ENGINE_ROOT` names.
- **Xcode 15.2 to 27.9** (26.3 is what the host runs), selected with `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer` and its license accepted with `sudo xcodebuild -license accept`.
- **Xcode's Metal toolchain**, which Xcode 26 downloads separately: `xcodebuild -downloadComponent metalToolchain`.
- **Homebrew's LLVM**, for `unreal:lint` alone: `brew install llvm`, whose clang-tidy must have the major version of the pinned clang-format (the version of `@wasm-fmt/clang-format` in this workspace's `package.json`, which is LLVM's); `unreal:lint` names it where the installed one differs.

Each command checks what it needs and fails with the command that fixes it. From a fresh checkout:

```sh
npm run unreal:build      # build the editor and the project's modules
npm run unreal:generate   # write the stage's meshes, materials and map into Content/
npm run unreal:game       # play the stage in a window
```

## Reference

Every command is a script of the workspace; `npm run <script> -- --help` lists its flags.

| Script              | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unreal:build`      | Builds the editor target `PerihelionEditor` for the Mac.                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `unreal:generate`   | Runs the Generator headless: it writes every asset under `Content/`, which git ignores, and fails where the engine's result file reports an error. `npm run unreal:generate -- --only Materials,Map` runs only the steps named; `--twice` runs them a second time and fails, naming each file, where the second run saves a file otherwise than the first or saves none, and where the first run saves nothing (a dot file or symbolic link in `Content/` is not content). |
| `unreal:test`       | Runs the Automation tests below `Perihelion` headless, without rendering, and fails naming each test that did not pass.                                                                                                                                                                                                                                                                                                                                                    |
| `unreal:editor`     | Opens the project in the editor, with the Unreal MCP server on port 8111.                                                                                                                                                                                                                                                                                                                                                                                                  |
| `unreal:mcp`        | Waits for the editor's MCP server, lists its toolsets and, with `--call <tool> --arguments <json object>`, calls one and prints its answer.                                                                                                                                                                                                                                                                                                                                |
| `unreal:game`       | Plays the stage in a window (`--resolution 2560x1440`, 1920x1080 by default), with Remote Control.                                                                                                                                                                                                                                                                                                                                                                         |
| `unreal:capture`    | Captures one settled frame to `Saved/Agent/<name>.png` (`--name`, `front` by default) and, with `--perf <seconds>`, its frame times to `<name>.perf.json`; where it watches from, how long it settles and when it fails: below.                                                                                                                                                                                                                                            |
| `unreal:remote`     | Drives and reads the running game over Remote Control, in a lighting desk's words: below.                                                                                                                                                                                                                                                                                                                                                                                  |
| `reference:capture` | Captures the three.js study's reference frames in Google Chrome to `Saved/Reference/frames/<view>_<seconds>s.png` (`--view`, `--time`, repeatable).                                                                                                                                                                                                                                                                                                                        |
| `reference:bench`   | Measures the three.js study's frame times per View in a Chrome window, each once the GPU is idle, into `Saved/Reference/bench-<width>x<height>.json`.                                                                                                                                                                                                                                                                                                                      |
| `compare:frames`    | Sets each reference frame beside the stage's capture of the same name (`Saved/Agent/<view>_<seconds>s.png`) in `Saved/Comparison/frames/`.                                                                                                                                                                                                                                                                                                                                 |
| `fmt:source`        | Lays out the C++ and C# below `Source/` with the pinned clang-format; `fmt:source:check` only checks it. `fmt` and `fmt:check` run them after the TypeScript.                                                                                                                                                                                                                                                                                                              |
| `unreal:lint`       | Checks the C++ with clang-tidy in the checks of [`.clang-tidy`](.clang-tidy), prints each finding as `file:line:column check message`, then each unit it did not finish or fix, and fails on any. `--fix` applies the fixes that only rewrite in place; run `fmt:source` after it.                                                                                                                                                                                         |

Every `unreal:*` command but `unreal:build`, `unreal:lint`, `unreal:mcp` and `unreal:remote` needs `unreal:build` to have run, `unreal:remote` needs `unreal:game` running, `unreal:generate`, `unreal:test` and `unreal:capture` give up after an hour, or after ten minutes without progress, and `unreal:lint` gives the build tool half an hour to write the compile database and clang-tidy ten minutes per translation unit. `unreal:lint` needs no host-wide engine lock, so nothing wraps the whole run in one: it starts no `UnrealEditor`, and the build tool waits for any other with `-WaitMutex`.

`unreal:capture` takes the frame as its flags say, and judges the run as `unreal:generate` does:

- **Where from and when.** `--view crane --time 16.25` holds that View and moment (`--playing` plays on), `--screen-percentage 50` renders at half resolution, and `--camera=-7.6,2.1,2.8 --target=-1,1.5,0.25` takes the frame through a camera standing at the first point of the stage plan, in metres (across, up, toward the audience), looking at the second, with a `--focal-length` of 4 to 1000 mm (50 by default); a point that starts with a minus is joined to its flag with `=`.
- **How long it settles.** `--frames <n>` lets the image settle for that many frames before it is written (`-AgentCaptureFrames=`, 30 by default): at 30 two captures of one held moment differ by about 0.1/255 from the temporal history, at 240 by 0.006 to 0.05, so raise it where a comparison needs differences finer than that.
- **When it fails.** It fails with `EngineRunUnclean` where the game's result file reports a reason other than ok or a logged error (the stage logs one for a material that did not compile), and where its own run's log warns that the engine drew its grey default material in place of a material that did not compile or that misses a usage flag, naming each one (with its usages); with `EngineResultUnreadable` where no log in the game's log folder, or more than one, names the capture, the command line and the seed its result file gives; and with `CaptureIncomplete`, naming each file the engine did not write.

`unreal:remote` drives the stage as a lighting desk does: playback plays the built-in Score, and what the programmer sets holds on its channel (show, fixtures, trusses, lasers) until it is released. Each subcommand takes `--websocket` to go over port 30020 instead of 30010, and `-- <subcommand> --help` lists its flags with their units and ranges:

| Subcommand      | What it does                                                                                                                                                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get-state`     | Prints the stage's state as JSON: the transport, the tempo, beat and Act, the View, and whether each channel plays back or holds the programmer's.                                                                                          |
| `watch`         | Prints the state as JSON each time it changes, at most ten lines a second, until Ctrl-C; always over WebSocket.                                                                                                                             |
| `set-view`      | Shows the stage from a View (`--view crane`), turned (`--yaw`) and tilted (`--pitch`) in degrees, and zoomed (`--zoom`, 1 to 7).                                                                                                            |
| `set-transport` | Moves the transport to a moment (`--time 16.25`, 0 to 90 seconds), held unless `--playing`, at a `--rate` from 0 to 8.                                                                                                                      |
| `next-act`      | Jumps the transport to the start of the next Act.                                                                                                                                                                                           |
| `set-show`      | Programs the show's state: `--act`, `--tempo`, `--beat`, `--primary 1,0.1,0.05`, the screens and `--wall-level`, the effects (`--flames-at 61`) and `--baffles`.                                                                            |
| `set-fixtures`  | Programs moving heads by `--id` (0 to 497), or by `--group` with or without `--index`, with a flag for each of a head's channels: `--pan`, `--dimmer`, `--color`, `--rotating-gobo 2`, `--prism`, `--blade-top 0.4 --blade-top-angle=-10` … |
| `set-trusses`   | Programs where a `--rail` or `--flown` batten hangs: `--height` in metres, `--tilt` in degrees, and a Flown batten's `--travel` from 0 to 1 (a Rail takes none).                                                                            |
| `set-lasers`    | Programs projectors by `--index` (0 to 25), `--bank` or gap column (`--gap`, 0 to 9): `--pattern`, `--level`, `--color`, `--phase` and the answer Cue's `--cue`, `--cue-level`, `--cue-phase`, `--[no-]cued`.                               |
| `release`       | Releases the programmer's values on the `--channel` named (repeatable), or on every channel.                                                                                                                                                |
| `get-property`  | Prints the stage actor's `--property` (`Seconds`, `View` or `ControlSource`) as JSON, in the words `get-state` prints it in (`"floor"`), the three the stage's guard lets a client read.                                                    |
| `info`          | Lists the routes Remote Control serves.                                                                                                                                                                                                     |

What the stage serves, on this machine only:

| Port  | Server                                                                                                                                |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 30010 | Remote Control over HTTP: reads of the stage actor's state and calls of its functions only ([its API](../../docs/remote-control.md)). |
| 30020 | Remote Control over WebSocket, as above, and the stage's state push.                                                                  |
| 8111  | The editor's MCP server at `/mcp`, while `unreal:editor` runs.                                                                        |

## Limits

- The project does not build in CI: no runner has the engine. CI runs the workspace's gates; the C++ is built, tested and linted on the Mac.
- Mac only: the project targets Metal SM6, and no other platform.
- Nothing under `Content/` is committed: a fresh checkout has an empty stage until `unreal:generate` has run.
- One port is open beyond this machine while the engine runs: the launcher build binds its trace control port, 1985, on every interface, and no setting closes it.
- `reference/Perihelion.html` is the three.js study the stage is designed from, its design reference ([ADR 0038](../../docs/adr/0038-the-original-is-the-design-reference-and-the-stage-is-built-with-the-engines-own-systems.md)): the stage is rebuilt from what it shows, not from its code. It is vendored byte for byte with its MIT notice, never edited, and the formatter skips it.

## Development

The gates need no engine: `npm run fmt:check` also checks the layout of the C++ and C# below `Source/` with clang-format, and `npm run fmt` applies it. [`AGENTS.md`](../../AGENTS.md) of the project says how to work on the project, and its [`CONVENTIONS.md`](../../CONVENTIONS.md) how its Unreal code is written.
