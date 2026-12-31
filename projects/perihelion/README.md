# Perihelion

Perihelion is a concert stage in Unreal Engine 5.9 that renders on a Mac with Apple silicon and on Linux. It uses Nanite, hardware ray tracing, and the engine's own geometry, materials, lights, fog and effects. People play its show from the Launcher, a desktop app that downloads the stage ([ADR 0039](docs/adr/0039-the-launcher-is-an-electron-app-built-with-effect-on-react-router.md)).

## Workspaces

- [`apps/stage/`](apps/stage/README.md): `@microeinhundert/perihelion-stage`, the Unreal project (`Perihelion.uproject`) and the scripts that run it. It is private.
- [`apps/launcher/`](apps/launcher/README.md): `@microeinhundert/perihelion-launcher`, the desktop app that downloads and starts the stage and plays its show. It is private.
- [`apps/docs/`](apps/docs/README.md): `@microeinhundert/perihelion-docs`, the documentation for people who program the stage. The docs site serves it at `/perihelion/`. It is private.
- [`packages/launcher-cli/`](packages/launcher-cli/README.md): `@microeinhundert/perihelion-launcher-cli`, the command line that fetches the Launcher's voice, packages the Launcher and signs what it downloads. It is private.
- [`packages/remote-control/`](packages/remote-control/README.md): `@microeinhundert/perihelion-remote-control`, the typed client of the stage's Remote Control. It is private.
- [`packages/score/`](packages/score/README.md): `@microeinhundert/perihelion-score`, the format of a Track's music and of the Score laid over it. It is private.
- [`packages/score-reader/`](packages/score-reader/README.md): `@microeinhundert/perihelion-score-reader`, the reader of the files in that format. It is private.
- [`packages/stage-cli/`](packages/stage-cli/README.md): `@microeinhundert/perihelion-stage-cli`, the command line that builds, runs and drives the stage. It is private.
- [`packages/stage-files/`](packages/stage-files/README.md): `@microeinhundert/perihelion-stage-files`, the server that gives the stage its announcements, music and Scores by ID. It is private.
- [`packages/typeface/`](packages/typeface/README.md): `@microeinhundert/perihelion-typeface`, the typeface of the Launcher and the stage, in one font file. It is private.

## Usage

You need Unreal Engine 5.9, on a Mac with Xcode or on Linux. Run these commands from the repository root:

```sh
npm run unreal:build --workspace=@microeinhundert/perihelion-stage
npm run unreal:generate --workspace=@microeinhundert/perihelion-stage
npm run unreal:game --workspace=@microeinhundert/perihelion-stage
```

1. The first command builds the C++.
2. The second command writes the assets of the stage.
3. The third command opens the stage in a window, with Remote Control on `127.0.0.1:30010`.

The stage's [README](apps/stage/README.md) lists what you must install. The [docs](<apps/docs/content/docs/(guides)/getting-started.mdx>) continue from here to the first request.

## Development

The gates of the workspaces run without the engine, in CI and on any machine. The C++ is built and tested only on a computer with the engine, a Mac or a Linux one. Contributors read [`AGENTS.md`](AGENTS.md).

## Knowledge

- [`AGENTS.md`](AGENTS.md): the agent instructions.
- [`CONVENTIONS.md`](CONVENTIONS.md): the conventions of the Unreal code.
- [`GLOSSARY.md`](GLOSSARY.md): the terms.
- [`docs/adr/`](docs/adr/): the decisions.
- [`docs/design-sheet.md`](docs/design-sheet.md): the stage in numbers.
- [`docs/remote-control.md`](docs/remote-control.md): what a change to the stage's API must keep.
- [`docs/remote-control-sessions.md`](docs/remote-control-sessions.md): recorded sessions with a running stage, which tests read.
- [`docs/research/`](docs/research/): facts from outside sources and measurements.
