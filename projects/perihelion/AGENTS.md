# Perihelion: agent instructions

Perihelion is a concert stage built with Unreal Engine 5.9's own systems on the Mac and played from the Launcher ([`README.md`](README.md)). These instructions add to the root [`AGENTS.md`](../../AGENTS.md). The C++, C# and HLSL follow [`CONVENTIONS.md`](CONVENTIONS.md); the words follow [`GLOSSARY.md`](GLOSSARY.md).

`<Engine>` below is the engine root: `$UNREAL_ENGINE_ROOT`, or the launcher's `/Users/Shared/Epic Games/UE_5.9`. `<Stage>` is `projects/perihelion/apps/stage`, the workspace `@microeinhundert/perihelion-stage`, which holds `Perihelion.uproject`.

## Building from the design sheet

The design sheet says what the stage is, and the engine's own system for each job builds it (ADR 0038):

- **Read the sheet for what a thing is**: where it stands, its size, shape, finish and colour, how the show moves it, how each View sees it. The numbers live in the design sheet of [`docs/design-sheet.md`](docs/design-sheet.md), in the stage plan's frame; a number missing there is decided and added there first.
- **Build it the engine's way**: Geometry Script for meshes, material graphs for surfaces, spot lights in volumetric fog for beams, Niagara for haze, dust, jets and pyro, cine cameras and the post-process volume for the image, `FRandomStream` for variety ([Building with the engine](docs/conventions/building.md)).
- **The test**: writing a computation that one of the engine's systems makes already is the moment to stop and decide how that system produces the result instead.
- **Prove it by design facts and by eye**: Specs assert the design sheet's numbers with tolerances a viewer could see, and captures show each View at the moments the change touches.

## Where things are

- `<Stage>/Source/`: the runtime module `Perihelion` and the editor module `PerihelionEditor` with the Generator; `Shaders/` the HLSL; `Config/Default*.ini` the settings, decided in the ADRs (`docs/adr/`, from 0033).
- `<Stage>/Content/` is a build product of `npm run unreal:generate` and is git-ignored (ADR 0034): a change to an asset is a change to the Generator's C++. Never save an asset from the editor, and never edit one as text.
- `<Stage>/src/`: the workspace's Effect command line, which every `unreal:*` script runs. A new kind of engine run is a builder in `src/shared/model/engine-runs.ts`, a command in `src/app/cli/` and an `unreal:<name>` script.
- [`apps/docs/`](apps/docs/AGENTS.md): the docs of programming the stage, a docs contribution whose reference comes from the client's schemas and the stage's `tooling/reference/print-reference.ts`.
- [`docs/research/unreal-5.9-on-apple-silicon.md`](docs/research/unreal-5.9-on-apple-silicon.md): what holds for Unreal 5.9 on this Mac, with its sources, and the open questions only a running editor answers. Read it before changing the renderer settings, Remote Control or a command line.

## The GPU

- **A wedged GPU.** The sign: `ioreg -r -d 1 -c IOAccelerator` reports Device, Renderer and Tiler utilisation at 100 % with `recoveryCount` 0 while nothing draws, and an engine program that was ended stays in `ps` in state `E` and takes no signal. On this sign end every engine program at once, whether it draws or not, start none, and open a `ready-for-human` issue assigned to the owner ([The loop](../../docs/agents/loop.md#the-states-of-an-issue)) before anything else, since they alone restart the Mac: the window server can stop answering and take the Mac down with it (on 24 December within 28 minutes, while runs that drew nothing went on). One wedge cleared by itself (on 25 December after about 20 minutes with nothing running), so read the sign again before a restart, and draw nothing until all three read 0 %.
- **A run that draws starts only on the owner's word, until #2831 is closed**: their comment on the ticket that answers the question naming the runs, which holds for those runs alone. A run that draws can hang in its first frames and wedge the GPU, and the window server has then failed within 50 s, before anyone could read the sign. It happened four times: three in runs held after the confetti's shot with the confetti on (45.02 s, 52.5 s, 61 s), and once at 16.25 s with the confetti off, after 23 clean captures of the same sitting, so no moment and no setting is known to be safe.
  - **The runs that draw:** `unreal:capture`, `unreal:bench`, `unreal:game`, `unreal:editor` and `compare:reaches`. A ticket that needs one is blocked until that comment ([When to ask](../../docs/agents/work-tracking.md#when-to-ask)): do everything else first, and have the question name the runs, how many they are, and that the owner saves their work before they answer.
  - **The runs that draw nothing:** `unreal:build`, `unreal:lint`, `unreal:global-shaders`, `unreal:generate` and `unreal:test`, the last three on the engine's null driver.
  - Read the sign before and after every run that draws, and keep to `--set Perihelion.Confetti.Show=0` at 45 s or later.

## What always holds

- **The engine runs through the workspace's `unreal:*` scripts**, one run at a time on the host's engine line, and unattended ones in agent mode.
- **A zero exit is not success.** Read the run's result file, and generate until it ends clean before you test.
- **Nothing goes to the internet**, and what listens stays on the loopback address. No proof of a report runs against sentry.io.
- **The docs follow the stage's look too**: beside a page's words and its example, its picture ([Updating the docs with the stage](apps/docs/docs/agents/updating-with-the-stage.md)).
- **What needs the owner's Mac.** A ticket that changes `<Stage>/Source/`, `Shaders/` or `Config/`, or that runs the engine, runs there and carries the label `runs-on-mac`; one for the Launcher, the command line or the docs alone needs no engine and runs in the cloud. A worktree with a built stage costs 11 GiB and a full build, so a spec's tickets that build the stage block each other in a row, and each removes its worktree at its end.
- **One saturating step at a time**: `unreal:build` and `unreal:lint` each take every core of the Mac.
- **The harness lays out the C++, C# and shaders you write**, and at a session's stop checks what changed in them; a subagent runs those checks itself ([Gates](docs/agents/gates.md)).
- **A failing `git` or other `/usr/bin` tool** can mean that Xcode's license is not accepted, a step of the owner's ([Gates](docs/agents/gates.md)).

## Read before you act

Each topic has one file, which holds its rules in full. Read it before the first step it covers, a subagent included.

- **Any C++, C# or HLSL**: [Conventions](CONVENTIONS.md), a short core that holds for every change and an index that says when the reference of each topic is due.
- **The first engine run or build, a failed one, or its log**: [Engine runs](docs/agents/engine-runs.md), what each command needs and leaves, what a change has to build and generate, and the engine's own skills.
- **A picture, a film or a comparison of two, or any claim about how the stage looks**: [Captures](docs/agents/captures.md).
- **What a setting costs, or any claim about how fast the stage runs**: [GPU times](docs/agents/gpu-times.md).
- **Driving a running stage, or a change to its commands or the guard**: [Remote Control](docs/agents/remote-control.md).
- **Looking into the open editor**: [The editor and its MCP server](docs/agents/editor-and-mcp.md).
- **The Launcher's parts, their look or their stories, and any change to the Launcher outside its tests**: [The Launcher's design system](docs/agents/launcher-design-system.md).
- **Before a commit, a push or a pull request with a change to the stage**: [Gates](docs/agents/gates.md), a ticket's checks, the whole stage's, the comments, the HLSL and the C++ lint.
