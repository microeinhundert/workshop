# The Unreal project is a workspace whose gates run without the engine

- Status: accepted
- Date: 2026-12-20
- Issue: #2341 (spec #2317)

## Context

The stage is an Unreal Engine 5.9 project (`Perihelion.uproject`, its C++ under `Source/`), built and run on a Mac with Xcode. The repository's CI has neither: its runners carry Node and no engine, and an engine install is about 100 GB. The repository's harness (format, lint, type check, tests, coverage, the structure checks and the task graph) works on npm workspaces, and the Effect app that will drive the show lives in the same repository.

## Decision

The Unreal project is the npm workspace `@microeinhundert/perihelion-stage` (`projects/perihelion/apps/stage/`), private, with the `.uproject` at its root. Its `package.json` carries two kinds of scripts:

- **The gates**, which need only Node: `fmt`/`fmt:check` (oxfmt for the TypeScript, then clang-format over `Source/`'s C++ and C# and the shaders, run through the WebAssembly build `@wasm-fmt/clang-format` pinned in the manifest), `lint`, `typecheck`, `test` and `test:coverage`. They run in CI like any workspace's.
- **`unreal:*`**, which run the engine: `build`, `generate`, `test`, `editor`, `mcp`, `game` and `capture`. Each is a command of the workspace's own Effect command line (`src/app/cli.ts`), which finds the engine (`UNREAL_ENGINE_ROOT`, else the launcher's folder), checks Xcode and its Metal toolchain first, and fails with the command that fixes what is missing.

There is no `build` script, so `turbo run build` never asks for the engine.

## Considered options

- **A folder outside the workspaces, with shell scripts.** Rejected: its scripts would have no tests, no lint and no task graph, and the boundary checks would not see it.
- **Engine builds in CI** (a self-hosted Mac runner). Not now: it needs a machine that is always on. The `unreal:*` commands are written so a runner could call them later.
- **clang-format from Homebrew or Xcode.** Rejected: its version would differ between machines and CI. The WebAssembly build is pinned with the rest of the lockfile.

## Consequences

- CI proves the command lines and the C++ layout, never that the C++ compiles; `npm run unreal:build` and `npm run unreal:test` on a Mac prove that, and a pull request that changes `Source/` says it ran them.
- The command line's tests script every process, so they say what each `unreal:*` command runs, not what the engine does with it.
- CI proves no shader either: clang-format lays the HLSL (`Shaders/*.ush`, `*.usf`) out by reading it as C++, and the workspace's own check holds its names and forms ([HLSL](../../CONVENTIONS.md#hlsl)), but only an engine run compiles it (#2739).
