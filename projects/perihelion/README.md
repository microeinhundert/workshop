# Perihelion

Perihelion is a concert stage rendered in Unreal Engine 5.9 with Nanite and hardware ray tracing on an Apple silicon Mac, built with the engine's own geometry, materials, lights, fog and effects. Its show will be programmed and played from the Launcher, a desktop app that downloads the stage, takes a track and has its lighting programmed by a model and by hand ([ADR 0039](docs/adr/0039-the-launcher-is-an-electron-app-built-with-effect-on-react-router.md)).

## Workspaces

- [`apps/stage/`](apps/stage/README.md): `@microeinhundert/perihelion-stage`, the Unreal project (`Perihelion.uproject`) and the command line that builds, generates, tests, runs and drives it, and measures its captures. It is private.
- [`apps/docs/`](apps/docs/README.md): `@microeinhundert/perihelion-docs`, the documentation of programming the stage's lights and visuals and of its Remote Control, which the repository's docs site serves at `/perihelion/`. It is private.
- [`apps/launcher/`](apps/launcher/README.md): `@microeinhundert/perihelion-launcher`, the desktop app for Macs with Apple silicon that downloads the stage, starts and stops it and plays its show. It is private.
- [`packages/remote-control/`](packages/remote-control/README.md): `@microeinhundert/perihelion-remote-control`, the typed client of the stage's Remote Control, over HTTP or WebSocket, for the command line and the Launcher. It is private.

## Usage

On a Mac with Unreal Engine 5.9 and Xcode, from the repository root:

```sh
npm run unreal:build --workspace=@microeinhundert/perihelion-stage
npm run unreal:generate --workspace=@microeinhundert/perihelion-stage
npm run unreal:game --workspace=@microeinhundert/perihelion-stage
```

The first builds the C++, the second writes the stage's assets and the third opens the stage in a window, with Remote Control on `127.0.0.1:30010`. The workspace's [README](apps/stage/README.md) lists what has to be installed and every command, and the [docs](<apps/docs/content/docs/(guides)/getting-started.mdx>) take it from there to the first request.

## Development

[`AGENTS.md`](AGENTS.md) says where things are, how to run the engine unattended and how to drive the editor through its MCP server; [`CONVENTIONS.md`](CONVENTIONS.md) holds the core rules of the C++, C# and HLSL and leads to the others. The gates of the workspace run without the engine, in CI as anywhere; the C++ is built and its tests run on the Mac.

## Knowledge

- [`AGENTS.md`](AGENTS.md): the agent instructions for Perihelion.
- [`CONVENTIONS.md`](CONVENTIONS.md): the conventions of its Unreal code: the core that holds for every change, and the index of the references in `docs/conventions/`, one per topic.
- [`GLOSSARY.md`](GLOSSARY.md): its terms.
- [`docs/adr/`](docs/adr/): its decisions, from 0033.
- [`docs/design-sheet.md`](docs/design-sheet.md): the design sheet of the stage, how each part is built and how the work splits into packages.
- [`docs/remote-control.md`](docs/remote-control.md): what the stage's guard lets through and why its requests have their form, and the sessions recorded with a running stage.
- [`docs/research/unreal-5.9-on-apple-silicon.md`](docs/research/unreal-5.9-on-apple-silicon.md): what holds for Unreal Engine 5.9 on Apple silicon, with its sources.
