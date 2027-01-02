# @microeinhundert/perihelion-stage

This app is the Unreal Engine 5.9 project of Perihelion's stage (`Perihelion.uproject`). Its scripts build, generate, test, run and drive the stage on a Mac or on Linux, and measure its captures. They call the [command line of the stage](../../packages/stage-cli/README.md). The app is private.

## Usage

You need Unreal Engine 5.9 and the tools of your system. Each command checks what it needs. If something is missing, it fails and names the step that repairs it. `UNREAL_ENGINE_ROOT` names the engine's folder if the command does not find it.

**On a Mac** with Apple silicon:

- **Unreal Engine 5.9**. The Epic Games Launcher installs it to `/Users/Shared/Epic Games/UE_5.9`.
- **Xcode 15.2 to 27.9**. Select it with `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`. Accept its license with `sudo xcodebuild -license accept`.
- **Xcode's Metal toolchain**. From Xcode 26 on, it is a separate download: `xcodebuild -downloadComponent metalToolchain`.
- **Homebrew's LLVM**, only for `unreal:lint`: `brew install llvm`. The major version of its clang-tidy must be equal to that of the pinned clang-format (`@wasm-fmt/clang-format` in the [`package.json`](../../packages/stage-cli/package.json) of the command line).
- **ffmpeg**, only for `sync:measure` and `sync:record`: `brew install ffmpeg`. `sync:record` also needs macOS 15 and Xcode 16, or later versions.

**On Linux** with an x86-64 processor:

- **Unreal Engine 5.9**. Download Epic's build for Linux from [unrealengine.com](https://www.unrealengine.com/linux) and unpack it. Open its editor once: then the engine lists its folder in `~/.config/Epic/UnrealEngine/Install.ini`, where the commands find it. It brings its own compiler.
- **A graphics card that traces rays in hardware**, and its Vulkan driver. The stage was tested with a Radeon RX 7900 and Mesa's RADV driver.
- **clang-tidy**, only for `unreal:lint`: `uv tool install clang-tidy==<version>`. Take the version of the pinned clang-format, because their major versions must be equal.
- **ffmpeg** with `libx264`, only for `film` and `sync:measure`: the package `ffmpeg` of your distribution.

In a new checkout, run:

```sh
npm run unreal:build      # build the editor and the project's modules
npm run unreal:generate   # write the stage's meshes, materials and map into Content/
npm run unreal:game       # play the stage in a window
```

`package.json` lists the other scripts. `npm run <script> -- --help` describes a script and its flags. `unreal:remote -- --help` lists the commands that drive a running stage. The [docs](../docs/README.md) explain them.

To see a Score that is not the built-in one, write the examples into a folder and capture a moment of one:

```sh
npm run unreal:examples -- /tmp/example-shows
npm run unreal:capture -- --serve /tmp/example-shows --score tempo-change --time 24 --name tempo_change
```

To play one in the window, start `unreal:game` with the same `--serve`. It prints the ID of each file, and `unreal:remote -- load-track` takes three of them. The page "Play a Score of your own" of the docs explains it.

## Reference

### The engine line

A run of the engine uses many gigabytes, and the host does not have the memory for two. Thus all engine runs on the host wait in one line, for every checkout, and run one at a time in the order of their requests. These commands use the line: `unreal:global-shaders`, `unreal:generate`, `unreal:test`, `unreal:capture`, `unreal:sitting`, `unreal:bench`, `unreal:game`, `unreal:editor` and `compare:reaches`.

- **Waiting.** A run that waits names the runs before it on standard error. After three hours it fails with `EngineLineBusy`.
- **The folder of the line** is `~/Library/Caches/Perihelion/EngineLine-3` on a Mac and `~/.cache/Perihelion/EngineLine-3` on Linux. Its number is the version of the protocol. If a run is killed, its files stay there and the next run removes them. Do not delete anything by hand.
- **An open editor or game** keeps the line until a person closes it, also if its command was killed. The next run ends an unattended program itself.
- **What does not use the line.** `unreal:build`, `unreal:lint`, `npm ci`, the tests of a workspace, and an engine program that you start by hand. Do not run them while the engine runs. There is one exception: `unreal:lint -- --since` for a few files can run beside `unreal:test -- --filter` if you add `--parts 1`, so that only one engine runs.
- **Too little memory.** If the system ends a run because of this, the run fails with `EngineRunSignalled` and names `SIGKILL`. Run it again alone.

The time limits are:

| Run                      | Limit                                                                           |
| ------------------------ | ------------------------------------------------------------------------------- |
| An unattended engine run | One hour, or ten minutes without progress.                                      |
| `unreal:lint`            | 30 minutes for the compile database, and ten minutes for each translation unit. |

### The tests

`unreal:test` takes one turn in the line and starts several engines in it. Each engine runs a part of the tests. The number of engines depends on the threads and the memory of the machine: three threads and 7 GiB for each, after 12 GiB for everything else. `--parts` sets another number. The report of each part is in `Saved/Automation/Report/part-<n>`.

- **Some of the tests.** `--filter` runs only the tests whose full names start with a prefix. To run the tests of several Specs, repeat it in one command: an engine needs about 25 seconds before its first test, and the Specs of one command share that time. The command fails if a prefix has no test. It starts a further engine only for each 30 seconds of tests.

  ```sh
  npm run unreal:test -- --filter Perihelion.Desk --filter Perihelion.StageShow
  ```

- **How long the tests take.** After a run, the command writes the time of each test to `TestSeconds.json`, in the folder that contains the folder of the line. The next run uses these times to give each engine the same quantity of work. You can delete the file: the next run of all tests makes it again.

### The beams' shafts

`compare:shafts` checks that a gobo, a prism or a split colour wheel changes the shaft of a head in the haze, from the lens on. The Automation tests cannot check this, because they render nothing.

The command compares captures from one place. They show only the middle head of the apron, and the first capture has the open gate. The air is eight times as thick as in the show, so the shaft is brighter than the strips of the balconies and the lasers behind it:

```sh
npm run unreal:capture -- --camera=-4,3.5,5 --target=0,3.5,5 --focal-length 24 --time 40 --set Perihelion.Air.Haze=8 --set Perihelion.RigLights.Optics=15 --name shafts_open
npm run unreal:capture -- --camera=-4,3.5,5 --target=0,3.5,5 --focal-length 24 --time 40 --set Perihelion.Air.Haze=8 --set Perihelion.RigLights.Optics=16 --name shafts_images
npm run compare:shafts -- Saved/Agent/shafts_open.png Saved/Agent/shafts_images.png
```

You cannot compare a closed iris. It leaves 2 % of the open shaft, which is less than the check needs.

### The offset of sound and light

The Automation tests show that the light follows the moment that the engine believes is heard. Only a recording shows what a person gets. Measure it with a click track, because the strobe hits of the built-in Show fall on its clicks:

1. Write the click track: `npm run sync:track -- <folder>`.
2. Start the stage: `npm run unreal:game -- --serve <folder> --warned`. It prints the ID of the Track. Without `--warned`, the flashes are soft until a person answers the flash warning.
3. Load the Track: `npm run unreal:remote -- load-track --track <ID>`. The Show plays to it as soon as it is there. Then hold it, so that the recording begins in silence: `npm run unreal:remote -- set-transport`.
4. Start a recording:
   - **What the software does**, on a Mac: `npm run sync:record -- <recording>.mov`. It records the window and the sound of the stage for 400 seconds. The system must permit your terminal to record the screen.
   - **What a person gets**, with the loudspeakers and the screen: film the stage. Use 60 pictures a second or more, and do not move the camera.
5. After three seconds, start the Show: `npm run unreal:remote -- start-show --no-opening`.
6. After six minutes, stop the film. Measure each recording: `npm run sync:measure -- <recording>`.

- **The bar**: at the start and after five minutes, light and sound are at most 40 ms apart. The offset changes by at most 10 ms between the two.
- **The pictures of the stage.** The stage calculates for each picture how long it will take to the screen, and its light goes ahead of the sound by that time. A hit is seen in the next picture that the stage draws. If the stage draws ten pictures a second, a single hit is up to 50 ms early or late for this reason alone.
- **A film** can show the light up to one of its frames too early, because a camera names a frame by a moment of its exposure.

To see why one hit is late, have the stage log its pictures. This needs no recording and plays nothing aloud:

1. Start the stage: `npm run unreal:game -- --serve <folder> --warned --silent --log-pictures`.
2. Load the Track, and play the Show over the strobe hits. The first one is at 45 seconds.
3. Close the stage, and read its log: `npm run sync:pictures -- <log>`. On a Mac the log is `~/Library/Logs/Perihelion/Perihelion.log`. On Linux it is `Saved/Logs/Perihelion.log`.

The result says when the graphics processor completed the picture of each hit. It does not say how bright that picture is, or when the screen shows it.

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

- **What a report says about the computer**: the processor and its number of cores, the memory, the graphics processor, and the versions of the system and its kernel.
- **A crash** is sent by the next start, if it has the same `SENTRY_CONSENT`. Until then, the report is in `Saved/Sentry/`.
- **A stage that hangs before its first frame** does not report itself. The Launcher ends it after three minutes and reports that it did not answer.

## Limits

- The project does not build in CI, because no runner has the engine. CI checks only the layout and the comments of the sources. Build, test and lint the C++ on a computer with the engine.
- The stage renders with Metal (SM6) on a Mac and with Vulkan (SM6) on Linux. It does not run on Windows.
- **The Mac is the reference for the look and the cost.** The numbers of the docs and the pictures come from there. The same frame on Linux can differ in small details, so compare a capture only with one from the same computer.
- `Content/` is not committed. In a new checkout, the stage is empty until you run `unreal:generate`.
- **While the engine runs, one port is open to other machines.** The launcher build opens its trace control port, 1985, on every interface. No setting closes it.
- The shaft of a head is drawn. It is not a light, so it lights nothing beside it. A real head at full power gets a little light from its shaft: about 6 of 255 on the arm of its yoke, seen from 2 m.

## Development

Contributors read the [`AGENTS.md`](../../AGENTS.md) of the project, and its [`CONVENTIONS.md`](../../CONVENTIONS.md) for the Unreal code.
