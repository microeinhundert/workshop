# The hook path

Claude Code waits for a `PreToolUse` hook before every tool call, so a warm one stays under 200 ms of CPU time (`tests/app/cli.startup.timing.test.ts`, whose budgets carry their own measurements). Most of it is Node's start (about 25 ms) and Effect's own modules, compiled from the cache and evaluated; loading Effect unbundled from `node_modules` alone takes about 500 ms, which is why the kit ships as one bundle.

## Keeping it small

A hook call loads the bin's static imports and the modules a `harness.config.ts` imports from the kit; everything else loads through `loadChunk`. `tests/app/cli.import-graph.test.ts` fails when the command line, an adapter, the shell parser or the package-manager detection joins it. No test caps its size, so measure a change that grows it.

- **A built-in Policy's descriptor** (`<name>-constructor.ts`) loads on every call: schemas, constants and pure functions, with no work while it loads and no import of the rule, an adapter, the tracker, settings, or a module that imports the shell parser. A value both halves need lives in a model module or the descriptor, never in the rule.
- **Import a module the hook path shares through the same module the hook path imports it by.** By another one, `vp pack` splits it and what it needs into chunks every hook call then loads: a rule that imported `shell-writes.ts` directly, not through `tool-call-writes.ts`, cost three more files.
- **No module of the bundle uses a top-level `await`**: it turns off the optimization that folds shared modules into the chunks already loaded.
- **Code that is loaded on demand imports what it needs directly**: a second `loadChunk` inside a rule or a command saves nothing.
- **What the kit's main entry exports statically is on the path** of every TypeScript configuration, and so is the configuration: one that imports `effect` itself loads a second Effect, and each further module of its own costs a load (six more took about 2 ms).

## Measuring a change

`npm run measure:instructions -- [before] [after] [--runs N]` compares two builds (a revision, or a built `dist` folder, which needs no commit; `HEAD` and the working tree unless given) by the instructions a warm hook runs under `valgrind`. The count does not grow with the machine's load, where CPU time cannot resolve less than about 5 ms.

- Read a change below about 2 % as none: one build varies by up to 3 % from run to run, and two builds of the same path differed by 1.7 % in the medians of three runs.
- The default 5 runs take 5 to 13 minutes; `--runs 2` is a quick look for a large change.
- Milliseconds come from many warm runs of each build, interleaved, by fastest and median CPU time.

To try a bundling option, call `build` of `node_modules/vite/dist/tsdown/index.js` from a scratch script (`build({ config: false, entry: ['entry.ts'], outDir: 'out' })`): `vp pack` stops outside a package of the workspace.

## Measured, so not to try again

What the bundle does, by its gain on a warm hook: compile hints (about 22 % fewer instructions, 30 ms), its own chunk resolution (about 3 %, 11 ms), the larger young generation (15 ms), the command line on demand (10 to 20 ms), the rules on demand (6 ms), the spawner on demand (4 to 6 ms).

What was left out:

- **Hinting every function**, or only the larger ones: V8 then deserializes code nothing runs.
- **Wrapping object methods** as function properties for the hints: 0.4 to 0.5 % more instructions.
- **A cheaper namespace helper** than Rolldown's getter per export: 0 to 0.8 % fewer, within the spread.
- **Deferring the `/effect` barrel**, or a subpath per module: [ADR 0016](../../../../docs/adr/0016-the-effect-barrel-stays-one-entry.md).
- **Building the schemas on first use**: it would change the values the library exports, and the options of the built-ins are at most 4 ms.
- **One shared parse of a command** in `parse`, **protocol adapters on demand**, **chunks without non-ASCII characters**, **a still larger young generation**: no gain. A warm hook already collects no garbage.
