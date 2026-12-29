# @microeinhundert/perihelion-stage

This app is the Unreal Engine 5.9 project of Perihelion's stage (`Perihelion.uproject`) and its command line. The command line builds, generates, tests, runs and drives the stage on a Mac, and measures its captures. The app is private.

## Usage

You need a Mac with Apple silicon and:

- **Unreal Engine 5.9**. The Epic Games Launcher installs it to `/Users/Shared/Epic Games/UE_5.9`. For another folder, set `UNREAL_ENGINE_ROOT`.
- **Xcode 15.2 to 27.9**. The host uses 27.3 on macOS 27.3.1. Select it with `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`. Accept its license with `sudo xcodebuild -license accept`.
- **Xcode's Metal toolchain**. From Xcode 26 on, it is a separate download: `xcodebuild -downloadComponent metalToolchain`.
- **Homebrew's LLVM**, only for `unreal:lint`: `brew install llvm`. The major version of its clang-tidy must be equal to that of the pinned clang-format (`@wasm-fmt/clang-format` in the `package.json` of this workspace).

Each command checks what it needs. If something is missing, it fails and names the command that repairs it. In a new checkout, run:

```sh
npm run unreal:build      # build the editor and the project's modules
npm run unreal:generate   # write the stage's meshes, materials and map into Content/
npm run unreal:game       # play the stage in a window
```

`package.json` lists the other scripts. `npm run <script> -- --help` describes a script and its flags. `unreal:remote -- --help` lists the commands that drive a running stage. The [docs](../docs/README.md) explain them.

## Reference

### The engine line

A run of the engine uses many gigabytes, and the host does not have the memory for two. Thus all engine runs on the host wait in one line, for every checkout, and run one at a time in the order of their requests. These commands use the line: `unreal:global-shaders`, `unreal:generate`, `unreal:test`, `unreal:capture`, `unreal:sitting`, `unreal:bench`, `unreal:game`, `unreal:editor` and `compare:reaches`.

- **Waiting.** A run that waits names the runs before it on standard error. After three hours it fails with `EngineLineBusy`.
- **The folder of the line** is `~/Library/Caches/Perihelion/EngineLine-3`. Its number is the version of the protocol. If a run is killed, its files stay there and the next run removes them. Do not delete anything by hand.
- **An open editor or game** keeps the line until a person closes it, also if its command was killed. The next run ends an unattended program itself.
- **What does not use the line.** `unreal:build`, `unreal:lint`, `npm ci`, the tests of a workspace, and an engine program that you start by hand. Do not run them while the engine runs.
- **Too little memory.** If the system ends a run because of this, the run fails with `EngineRunSignalled` and names `SIGKILL`. Run it again alone.

The time limits are:

| Run                      | Limit                                                                           |
| ------------------------ | ------------------------------------------------------------------------------- |
| An unattended engine run | One hour, or ten minutes without progress.                                      |
| `unreal:lint`            | 30 minutes for the compile database, and ten minutes for each translation unit. |

### The beams' shafts

`compare:shafts` checks that a gobo, a prism or a split colour wheel changes the shaft of a head in the haze, from the lens on. The Automation tests cannot check this, because they render nothing.

The command compares captures from one place. They show only the middle head of the apron, and the first capture has the open gate. The air is eight times as thick as in the show, so the shaft is brighter than the strips of the balconies and the lasers behind it:

```sh
npm run unreal:capture -- --camera=-4,3.5,5 --target=0,3.5,5 --focal-length 24 --time 40 --set Perihelion.Air.Haze=8 --set Perihelion.RigLights.Optics=15 --name shafts_open
npm run unreal:capture -- --camera=-4,3.5,5 --target=0,3.5,5 --focal-length 24 --time 40 --set Perihelion.Air.Haze=8 --set Perihelion.RigLights.Optics=16 --name shafts_images
npm run compare:shafts -- Saved/Agent/shafts_open.png Saved/Agent/shafts_images.png
```

You cannot compare a closed iris. It leaves 2 % of the open shaft, which is less than the check needs.

### The crowd's portrait

Use a portrait to judge how the people of the crowd look. It shows twelve of them far behind the hall, where no light of the show reaches. The camera is 6 m in front of them. Thus you compare a changed head with the old one at the same distance and in the same light. The help texts of `Perihelion.Crowd.Lineup`, `LineupTurn` and `LineupMotion` explain their numbers:

```sh
npm run unreal:capture -- --camera=0,1.86,206.2 --target=0,1.86,199.7 --focal-length 58 --time 42 --frames 240 --set Perihelion.Crowd.Lineup=1 --set Perihelion.Crowd.LineupTurn=45 --name crowd_portrait
```

### Ports

The stage serves these ports, only on this machine:

| Port  | Server                                                                                                                           |
| ----- | -------------------------------------------------------------------------------------------------------------------------------- |
| 30010 | Remote Control over HTTP ([how to use it](../docs/README.md), [why its requests have their form](../../docs/remote-control.md)). |
| 30020 | Remote Control over WebSocket, and the stage's state push.                                                                       |
| 8111  | The editor's MCP server at `/mcp`, while `unreal:editor` runs.                                                                   |

### Reports

A game that a person plays can report faults to Sentry. The program that starts it must ask for this in the environment, as the Launcher does after the person agrees. [ADR 0044](../../docs/adr/0044-faults-are-reported-to-sentry-once-a-person-agrees.md) says what is sent and what is never sent. The build needs Sentry's plugin: run `npm run unreal:sentry`, then `npm run unreal:build`. The editor, a test, a capture and every other unattended run report nothing.

| Variable                         | Meaning                                                                                                                                                          |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SENTRY_DSN`                     | The address for the reports. Without it, Sentry does not start, and reports that an earlier run did not send are deleted.                                        |
| `SENTRY_CONSENT`                 | The id of the person's agreement, a UUID. Reports that were not sent under another id are deleted. All runs without a valid id share one agreement of their own. |
| `SENTRY_ENVIRONMENT`             | The environment of the reports. The default is `development`.                                                                                                    |
| `SENTRY_RELEASE`                 | The version of the reports. The default is `perihelion-stage@development`.                                                                                       |
| `SENTRY_TRACES_SAMPLE_RATE`      | The share of starts that send a trace, from 0 to 1. Without a valid number, no start sends one.                                                                  |
| `SENTRY_TRACE`, `SENTRY_BAGGAGE` | The trace that the start continues, in the form of Sentry's headers with these names. Without a valid one, the start has its own trace.                          |

- **What a report says about the Mac**: the chip and its number of cores, the memory, the graphics processor, and the versions of macOS and its kernel.
- **A crash** is sent by the next start, if it has the same `SENTRY_CONSENT`. Until then, the report is in `Saved/Sentry/`.
- **A stage that hangs before its first frame** does not report itself. The Launcher ends it after three minutes and reports that it did not answer.

## Limits

- The project does not build in CI, because no runner has the engine. CI runs the gates of the workspace. Build, test and lint the C++ on the Mac.
- The project supports only the Mac, with Metal SM6.
- `Content/` is not committed. In a new checkout, the stage is empty until you run `unreal:generate`.
- **While the engine runs, one port is open to other machines.** The launcher build opens its trace control port, 1985, on every interface. No setting closes it.
- The shaft of a head is drawn. It is not a light, so it lights nothing beside it. A real head at full power gets a little light from its shaft: about 6 of 255 on the arm of its yoke, seen from 2 m.

## Development

The gates need no engine. `npm run test:models` checks the model of the engine line, which `npm run test` leaves out. Contributors read the [`AGENTS.md`](../../AGENTS.md) of the project, and its [`CONVENTIONS.md`](../../CONVENTIONS.md) for the Unreal code.
