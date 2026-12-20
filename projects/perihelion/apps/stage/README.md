# @microeinhundert/perihelion-stage

The Unreal Engine 5.9 project of Perihelion's stage (`Perihelion.uproject`) and the command line that builds, generates, tests and runs it on a Mac. It is private.

## Usage

It needs, on an Apple silicon Mac:

- **Unreal Engine 5.9**, installed by the Epic Games Launcher to `/Users/Shared/Epic Games/UE_5.9`, or anywhere `UNREAL_ENGINE_ROOT` names.
- **Xcode 15.2 to 27.9** (26.3 is what the host runs), selected with `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer` and its license accepted with `sudo xcodebuild -license accept`.
- **Xcode's Metal toolchain**, which Xcode 26 downloads separately: `xcodebuild -downloadComponent metalToolchain`.

Each command checks what it needs and fails with the command that fixes it. From a fresh checkout:

```sh
npm run unreal:build      # build the editor and the project's modules
npm run unreal:generate   # write the stage's meshes, materials and map into Content/
npm run unreal:game       # play the stage in a window
```

## Reference

Every command is a script of the workspace; `npm run <script> -- --help` lists its flags.

| Script            | What it does                                                                                                                                               |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unreal:build`    | Builds the editor target `PerihelionEditor` for the Mac.                                                                                                   |
| `unreal:generate` | Runs the Generator headless: it writes every asset under `Content/`, which git ignores.                                                                    |
| `unreal:test`     | Runs the Automation tests below `Perihelion` headless, without rendering, and fails naming each test that did not pass.                                    |
| `unreal:editor`   | Opens the project in the editor, with the Unreal MCP server on port 8111.                                                                                  |
| `unreal:mcp`      | Waits for the editor's MCP server, lists its toolsets and, with `--call <tool> --arguments <json object>`, calls one and prints its answer.                |
| `unreal:game`     | Plays the stage in a window (`--resolution 2560x1440`, 1920x1080 by default), with Remote Control.                                                         |
| `unreal:capture`  | Captures one settled frame to `Saved/Agent/<name>.png` (`--name`, `front` by default) and, with `--perf <seconds>`, its frame times to `<name>.perf.json`. |

Every command but `unreal:build` and `unreal:mcp` needs `unreal:build` to have run, and `unreal:generate`, `unreal:test` and `unreal:capture` give up after an hour, or after ten minutes without progress.

What the stage serves, on this machine only:

| Port  | Server                                                                                                                                        |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 30010 | Remote Control over HTTP: property reads and writes, and calls of the stage actor's functions only ([its API](../../docs/remote-control.md)). |
| 30020 | Remote Control over WebSocket, as above, and the stage's state push.                                                                          |
| 8111  | The editor's MCP server at `/mcp`, while `unreal:editor` runs.                                                                                |

## Limits

- The project does not build in CI: no runner has the engine. CI runs the workspace's gates; the C++ is built and tested on the Mac.
- Mac only: the project targets Metal SM6, and no other platform.
- Nothing under `Content/` is committed: a fresh checkout has an empty stage until `unreal:generate` has run.
- One port is open beyond this machine while the engine runs: the launcher build binds its trace control port, 1985, on every interface, and no setting closes it.
- `reference/Perihelion.html` is the three.js original the stage is ported from, vendored byte for byte with its MIT notice: it is never edited, and the formatter skips it.

## Development

The gates need no engine: `npm run fmt:check` also checks the layout of the C++ and C# below `Source/` with clang-format, and `npm run fmt` applies it. [`AGENTS.md`](../../AGENTS.md) of the project says how to work on the project, and its [`CONVENTIONS.md`](../../CONVENTIONS.md) how its Unreal code is written.
