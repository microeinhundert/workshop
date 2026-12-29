# @microeinhundert/perihelion-stage

The Unreal Engine 5.9 project of Perihelion's stage (`Perihelion.uproject`) and the command line that builds, generates, tests, runs and drives it on a Mac, and measures its captures. It is private.

## Usage

It needs, on an Apple silicon Mac:

- **Unreal Engine 5.9**, installed by the Epic Games Launcher to `/Users/Shared/Epic Games/UE_5.9`, or anywhere `UNREAL_ENGINE_ROOT` names.
- **Xcode 15.2 to 27.9** (27.3 is what the host runs, on macOS 27.3.1), selected with `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer` and its license accepted with `sudo xcodebuild -license accept`.
- **Xcode's Metal toolchain**, which Xcode 26 downloads separately: `xcodebuild -downloadComponent metalToolchain`.
- **Homebrew's LLVM**, for `unreal:lint` alone: `brew install llvm`, whose clang-tidy must have the major version of the pinned clang-format (`@wasm-fmt/clang-format` in this workspace's `package.json`).

Each command checks what it needs and fails with the command that fixes it. From a fresh checkout:

```sh
npm run unreal:build      # build the editor and the project's modules
npm run unreal:generate   # write the stage's meshes, materials and map into Content/
npm run unreal:game       # play the stage in a window
```

`package.json` lists the other scripts, and `npm run <script> -- --help` says what each does and its flags. `unreal:remote -- --help` lists the commands that drive a running stage, and the [docs](../docs/README.md) teach them.

## Reference

### The engine line

An engine run takes many gigabytes, and the host has no memory to spare for a second one. So each of them (`unreal:global-shaders`, `unreal:generate`, `unreal:test`, `unreal:capture`, `unreal:bench`, `unreal:game`, `unreal:editor` and `compare:reaches`) takes its turn on the host's engine line, one at a time across every checkout, in the order they asked.

- **Waiting.** A run that has to wait names the runs ahead of it on standard error, and gives up after three hours with `EngineLineBusy`.
- **The line** is the folder `~/Library/Caches/Perihelion/EngineLine-3`, whose number is the version of its protocol. A run that was killed leaves its files there, and the next one removes them: nothing needs clearing by hand.
- **An editor or a game left open** holds the line until the person at it closes it, also where its command was killed. The next run ends an unattended program itself.
- **What it does not cover.** `unreal:build`, `unreal:lint`, `npm ci`, a workspace's tests and an engine program started by hand take no turn: run them with no engine run beside them. A run the system ended for want of memory fails with `EngineRunSignalled`, naming `SIGKILL`; run it again alone.

An unattended run gives up after an hour, or after ten minutes without progress. `unreal:lint` gives the build tool half an hour to write the compile database, and clang-tidy ten minutes per translation unit.

### The beams' shafts

`compare:shafts` holds what no Automation test can, since those render nothing: that a gobo, a prism or a split colour wheel leaves a head's shaft in the haze, from the lens on (#2464, #2530). It compares captures from one place of the apron's middle head alone, the open gate first, in air eight times as thick as the show's, where the shaft outshines the balconies' strips and the lasers behind it:

```sh
npm run unreal:capture -- --camera=-4,3.5,5 --target=0,3.5,5 --focal-length 24 --time 40 --set Perihelion.Air.Haze=8 --set Perihelion.RigLights.Optics=15 --name shafts_open
npm run unreal:capture -- --camera=-4,3.5,5 --target=0,3.5,5 --focal-length 24 --time 40 --set Perihelion.Air.Haze=8 --set Perihelion.RigLights.Optics=16 --name shafts_images
npm run compare:shafts -- Saved/Agent/shafts_open.png Saved/Agent/shafts_images.png
```

A closed iris leaves 2 % of the open shaft, less than the check takes for a shaft, so it cannot be compared.

### The crowd's portrait

What the crowd's people look like is judged in a portrait, twelve of them far behind the hall, where no light of the show reaches. The camera stands 6 m before them, so a change to a head is set beside the head before it at one distance and in one light. The help texts of `Perihelion.Crowd.Lineup`, `LineupTurn` and `LineupMotion` say what their numbers mean:

```sh
npm run unreal:capture -- --camera=0,1.86,206.2 --target=0,1.86,199.7 --focal-length 58 --time 42 --frames 240 --set Perihelion.Crowd.Lineup=1 --set Perihelion.Crowd.LineupTurn=45 --name crowd_portrait
```

### Ports

What the stage serves, on this machine only:

| Port  | Server                                                                                                                           |
| ----- | -------------------------------------------------------------------------------------------------------------------------------- |
| 30010 | Remote Control over HTTP ([how to use it](../docs/README.md), [why its requests have their form](../../docs/remote-control.md)). |
| 30020 | Remote Control over WebSocket, and the stage's state push.                                                                       |
| 8111  | The editor's MCP server at `/mcp`, while `unreal:editor` runs.                                                                   |

### Reports

A game a person plays can report what goes wrong to Sentry, where whoever starts it asks for that in its environment, as the Launcher does once the person has agreed ([ADR 0044](../../docs/adr/0044-faults-are-reported-to-sentry-once-a-person-agrees.md) says what is sent and what never is). It takes a build with Sentry's plugin: run `npm run unreal:sentry`, then `unreal:build`. The editor, a test, a capture and every other unattended run report nothing.

| Variable                         | What it says                                                                                                                                 |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `SENTRY_DSN`                     | The address reports go to. Without it nothing of Sentry's starts, and what an earlier run left to send is deleted.                           |
| `SENTRY_CONSENT`                 | The id of the person's yes, a UUID. What was left to send under another is deleted. Runs without a well-formed one share a yes of their own. |
| `SENTRY_ENVIRONMENT`             | The environment they are filed under, `development` where it is not set.                                                                     |
| `SENTRY_RELEASE`                 | The version they are filed under, `perihelion-stage@development` where it is not set.                                                        |
| `SENTRY_TRACES_SAMPLE_RATE`      | The share of starts that send a trace, from 0 to 1; none where it is not set or no such number.                                              |
| `SENTRY_TRACE`, `SENTRY_BAGGAGE` | The trace the start goes on with, as Sentry's headers of the same names write it. Without a well-formed one the start has its own trace.     |

- **What a report says of the Mac**: its chip and number of cores, the memory, the graphics processor, and the version of macOS and of its kernel.
- **A crash is sent by the next start**, if that has the same `SENTRY_CONSENT`. Until then it lies in `Saved/Sentry/`.
- **A Stage that hangs before its first frame** reports nothing itself: the Launcher ends it after three minutes and reports that it never answered.

## Limits

- The project does not build in CI: no runner has the engine. CI runs the workspace's gates; the C++ is built, tested and linted on the Mac.
- Mac only: the project targets Metal SM6, and no other platform.
- Nothing under `Content/` is committed: a fresh checkout has an empty stage until `unreal:generate` has run.
- One port is open beyond this machine while the engine runs: the launcher build binds its trace control port, 1985, on every interface, and no setting closes it.
- A head's own shaft is drawn and is no light, so it lights nothing beside it. A real head at full gets a little from its shaft, about 6 of 255 on the arm of its yoke from 2 m.

## Development

The gates need no engine. `npm run test:models` checks the model of the engine line, which `npm run test` leaves out. [`AGENTS.md`](../../AGENTS.md) of the project says how to work on it, and its [`CONVENTIONS.md`](../../CONVENTIONS.md) how its Unreal code is written.
