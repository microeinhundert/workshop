# Perihelion: agent instructions

Perihelion is a concert stage built with Unreal Engine 5.9's own systems on macOS and Linux and played from the Launcher ([`README.md`](README.md)). These instructions add to the root [`AGENTS.md`](../../AGENTS.md). The C++, C# and HLSL follow [`CONVENTIONS.md`](CONVENTIONS.md); the words follow [`GLOSSARY.md`](GLOSSARY.md).

`<Engine>` below is the engine root: `$UNREAL_ENGINE_ROOT`, or the launcher's `/Users/Shared/Epic Games/UE_5.9` on macOS and what `~/.config/Epic/UnrealEngine/Install.ini` lists on Linux. `<System>` is the engine's name for the system, `Mac` or `Linux`. `<Stage>` is `projects/perihelion/apps/stage`, the workspace `@microeinhundert/perihelion-stage`, which holds `Perihelion.uproject`.

## Building from the design sheet

The design sheet says what the stage is, and the engine's own system for each job builds it (ADR 0038):

- **Read the sheet for what a thing is**: where it stands, its size, shape, finish and colour, how the show moves it, how each View sees it. The numbers live in the design sheet of [`docs/design-sheet.md`](docs/design-sheet.md), in the stage plan's frame; a number missing there is decided and added there first.
- **Build it the engine's way**, with the system the engine has for each job ([Building with the engine](docs/conventions/building.md#the-engines-system-for-each-job)). Writing a computation that one of them makes already is the moment to stop and decide how that system produces the result instead.
- **Prove it by design facts and by eye**: [Specs](CONVENTIONS.md#tests) assert the design sheet's numbers, and captures show each View at the moments the change touches.

## Where things are

- `<Stage>/Source/`: the runtime module `Perihelion` and the editor module `PerihelionEditor` with the Generator; `Shaders/` the HLSL; `Config/Default*.ini` the settings, each with its reason beside it; `Scores/` the Score of the Opening, which a packaged stage carries.
- `<Stage>/Content/` is a build product of `npm run unreal:generate` and is git-ignored: a change to an asset is a change to the Generator's C++, never an asset saved from the editor or edited as text ([Assets](docs/conventions/building.md#assets)).
- [`packages/stage-cli/`](packages/stage-cli/README.md): the Effect command line `stage`, which every `unreal:*` script of `<Stage>` runs in its folder. A new kind of engine run is a builder in `packages/stage-cli/src/features/engine-runs/model/engine-runs.ts`, a command in `packages/stage-cli/src/app/cli/` and an `unreal:<name>` script in `<Stage>/package.json`.
- [`packages/launcher-cli/`](packages/launcher-cli/README.md): the Effect command line `launcher`, which the scripts of the Launcher run in its folder: it fetches the voice, packages the app and signs the Version lists.
- [`apps/docs/`](apps/docs/AGENTS.md): the docs of programming the stage, a docs contribution whose reference comes from the client's schemas and the command line's `packages/stage-cli/tooling/reference/print-reference.ts`.
- [`packages/docs-pictures/`](packages/docs-pictures/README.md): the recipe of every picture of the docs, `npm run due` for those a change made out of date and `npm run take` to take them again on the built stage.
- [`packages/stage-cli/src/shared/model/engine-platform.ts`](packages/stage-cli/src/shared/model/engine-platform.ts): all that the engine and its programs differ in between macOS and Linux, chosen once by `HostPlatform`. A new difference is a field there, never a question for the system elsewhere. In the C++ it is one `#if PLATFORM_MAC` in the file that owns the matter.
- [`docs/research/unreal-5.9-on-apple-silicon.md`](docs/research/unreal-5.9-on-apple-silicon.md): what holds for Unreal 5.9 on the Mac, with its sources, and the open questions only a running editor answers. Read it before changing the renderer settings, Remote Control or a command line.

## What always holds

- **The engine runs through the workspace's `unreal:*` scripts**, one run at a time on the host's engine line, and unattended ones in agent mode.
- **The engine phones home and listens on every interface unless its switches say otherwise**: a direct engine command takes the ones [Engine runs](docs/agents/engine-runs.md) lists.
- **The docs follow the stage's look too**: beside a page's words and its example, its picture ([Updating the docs with the stage](apps/docs/docs/agents/updating-with-the-stage.md)).
- **What needs a machine with the engine.** A ticket that changes `<Stage>/Source/`, `Shaders/` or `Config/`, or that runs the engine, carries the label `runs-locally` ([Which one a ticket needs](../../docs/agents/environments.md#which-one-a-ticket-needs)).
  - One judged by the reference look or by GPU times, that takes the docs' pictures, or that packages the Launcher takes `runs-on-mac`; one about Vulkan or the Linux build `runs-on-linux`.
  - One for the Launcher, the command line or the docs alone needs no engine and runs in the cloud.
  - A worktree with a built stage costs about 15 GiB and a full build, so a spec's tickets that build the stage block each other in a row, and each removes its worktree at its end.
- **The harness lays out the C++, C# and shaders you write**, and at a session's stop checks what changed in them; a subagent runs those checks itself ([Gates](docs/agents/gates.md)).

## Read before you act

Each topic has one file, which holds its rules in full. Read it before the first step it covers.

- **Any C++, C# or HLSL**: [Conventions](CONVENTIONS.md), all that nearly every change needs in one file, and when one of the three others is due.
- **The first engine run or build, a failed one, or its log**: [Engine runs](docs/agents/engine-runs.md) and [what needs a generate](docs/agents/engine-runs.md#what-needs-a-generate). A zero exit is not success, and `unreal:build` and `unreal:lint` run one at a time.
- **A picture, a film or a comparison of two, or any claim about how the stage looks**: [Captures](docs/agents/captures.md).
- **What a setting costs, or any claim about how fast the stage runs**: [GPU times](docs/agents/gpu-times.md).
- **Driving a running stage, or a change to its commands or the guard**: [Remote Control](docs/agents/remote-control.md).
- **Looking into the open editor**: [The editor and its MCP server](docs/agents/editor-and-mcp.md).
- **The Launcher's parts, their look or their stories, and any change to the Launcher outside its tests**: [The Launcher's design system](docs/agents/launcher-design-system.md).
- **Before a commit, a push or a pull request with a change to the stage**: [Gates](docs/agents/gates.md), a ticket's checks and the whole stage's.
