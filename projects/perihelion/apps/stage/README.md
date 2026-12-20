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

| Script              | What it does                                                                                                                                                                                                                                                                                   |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unreal:build`      | Builds the editor target `PerihelionEditor` for the Mac.                                                                                                                                                                                                                                       |
| `unreal:generate`   | Runs the Generator headless: it writes every asset under `Content/`, which git ignores, and fails where the engine's result file reports an error. `npm run unreal:generate -- --only Materials,Map` runs only the steps named.                                                                |
| `unreal:test`       | Runs the Automation tests below `Perihelion` headless, without rendering, and fails naming each test that did not pass.                                                                                                                                                                        |
| `unreal:editor`     | Opens the project in the editor, with the Unreal MCP server on port 8111.                                                                                                                                                                                                                      |
| `unreal:mcp`        | Waits for the editor's MCP server, lists its toolsets and, with `--call <tool> --arguments <json object>`, calls one and prints its answer.                                                                                                                                                    |
| `unreal:game`       | Plays the stage in a window (`--resolution 2560x1440`, 1920x1080 by default), with Remote Control.                                                                                                                                                                                             |
| `unreal:capture`    | Captures one settled frame to `Saved/Agent/<name>.png` (`--name`, `front` by default) and, with `--perf <seconds>`, its frame times to `<name>.perf.json`; `--view crane --time 16.25` holds that View and moment (`--playing` plays on), `--screen-percentage 50` renders at half resolution. |
| `unreal:remote`     | Drives and reads the running game over Remote Control, in a lighting desk's words: below.                                                                                                                                                                                                      |
| `reference:capture` | Captures the three.js study's reference frames in Google Chrome to `Saved/Reference/frames/<view>_<seconds>s.png` (`--view`, `--time`, repeatable).                                                                                                                                            |
| `reference:bench`   | Measures the three.js study's frame times per View in a Chrome window, each once the GPU is idle, into `Saved/Reference/bench-<width>x<height>.json`.                                                                                                                                          |
| `compare:frames`    | Sets each reference frame beside the stage's capture of the same name (`Saved/Agent/<view>_<seconds>s.png`) in `Saved/Comparison/frames/`.                                                                                                                                                     |
| `fmt:source`        | Lays out the C++ and C# below `Source/` with the pinned clang-format; `fmt:source:check` only checks it. `fmt` and `fmt:check` run them after the TypeScript.                                                                                                                                  |
| `unreal:lint`       | Checks the C++ with clang-tidy in the checks of [`.clang-tidy`](.clang-tidy), prints each finding as `file:line:column check message`, then each unit it did not finish or fix, and fails on any. `--fix` applies the fixes that only rewrite in place; run `fmt:source` after it.             |

Every `unreal:*` command but `unreal:build`, `unreal:lint`, `unreal:mcp` and `unreal:remote` needs `unreal:build` to have run, `unreal:remote` needs `unreal:game` running, `unreal:generate`, `unreal:test` and `unreal:capture` give up after an hour, or after ten minutes without progress, and `unreal:lint` gives the build tool half an hour to write the compile database and clang-tidy ten minutes per translation unit. `unreal:lint` needs no host-wide engine lock, so nothing wraps the whole run in one: it starts no `UnrealEditor`, and the build tool waits for any other with `-WaitMutex`.

`unreal:remote` drives the stage as a lighting desk does: playback plays the built-in Score, and what the programmer sets holds on its channel (show, fixtures, trusses, lasers) until it is released. Each subcommand takes `--websocket` to go over port 30020 instead of 30010, and `-- <subcommand> --help` lists its flags with their units and ranges:

| Subcommand                      | What it does                                                                                                                                                                |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get-state`                     | Prints the stage's state as JSON: the transport, the tempo, beat and Act, the View, and whether each channel plays back or holds the programmer's.                          |
| `watch`                         | Prints the state as JSON each time it changes, at most ten lines a second, until Ctrl-C; always over WebSocket.                                                             |
| `set-view`                      | Shows the stage from a View (`--view crane`), turned (`--yaw`) and tilted (`--pitch`) in degrees, and zoomed (`--zoom`, 1 to 7).                                            |
| `set-transport`                 | Moves the transport to a moment (`--time 16.25`, 0 up to 90 seconds), held unless `--playing`, at a `--rate`.                                                               |
| `next-act`                      | Jumps the transport to the start of the next Act.                                                                                                                           |
| `set-show`                      | Programs the show's state: `--act`, `--tempo`, `--beat`, `--primary 1,0.1,0.05`, the screens, the effects (`--flames-at 61`) and `--baffles`.                               |
| `set-fixtures`                  | Programs moving heads by `--id`, or by `--group` with or without `--index`: `--pan`, `--tilt`, `--zoom` in degrees, `--dimmer`, `--shutter`, `--color`.                     |
| `set-trusses`                   | Programs where a `--rail` or `--flown` batten hangs: `--height` in metres, `--tilt` in degrees, `--travel` from 0 to 1.                                                     |
| `set-lasers`                    | Programs a projector's look by `--index`: `--pattern`, `--level`, `--color`, `--phase` and the answer Cue's `--cue`, `--cue-level`, `--[no-]cued`.                          |
| `release`                       | Releases the programmer's values on the `--channel` named (repeatable), or on every channel.                                                                                |
| `get-property` / `set-property` | Reads a property by its object path (`--object`, `--property`): the stage's guard answers only the stage actor's state and refuses every write (`--value <json>`) with 403. |
| `info`                          | Lists the routes Remote Control serves.                                                                                                                                     |

What the stage serves, on this machine only:

| Port  | Server                                                                                                                                        |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 30010 | Remote Control over HTTP: property reads and writes, and calls of the stage actor's functions only ([its API](../../docs/remote-control.md)). |
| 30020 | Remote Control over WebSocket, as above, and the stage's state push.                                                                          |
| 8111  | The editor's MCP server at `/mcp`, while `unreal:editor` runs.                                                                                |

## Limits

- The project does not build in CI: no runner has the engine. CI runs the workspace's gates; the C++ is built, tested and linted on the Mac.
- Mac only: the project targets Metal SM6, and no other platform.
- Nothing under `Content/` is committed: a fresh checkout has an empty stage until `unreal:generate` has run.
- One port is open beyond this machine while the engine runs: the launcher build binds its trace control port, 1985, on every interface, and no setting closes it.
- `reference/Perihelion.html` is the three.js study the stage is designed from, its design reference ([ADR 0038](../../docs/adr/0038-the-original-is-the-design-reference-and-the-stage-is-built-with-the-engines-own-systems.md)): the stage is rebuilt from what it shows, not from its code. It is vendored byte for byte with its MIT notice, never edited, and the formatter skips it.

## Development

The gates need no engine: `npm run fmt:check` also checks the layout of the C++ and C# below `Source/` with clang-format, and `npm run fmt` applies it. [`AGENTS.md`](../../AGENTS.md) of the project says how to work on the project, and its [`CONVENTIONS.md`](../../CONVENTIONS.md) how its Unreal code is written.
