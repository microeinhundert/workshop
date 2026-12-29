# @microeinhundert/kit-foundation

This package contains the configuration and command-line parts that every configurable command-line tool here shares. Such a tool has:

- a `<tool>.config.ts` or `.json` at the repository root, with entries that name a constructor by `use`;
- an `extend` chain that can only tighten the configuration;
- the same four configuration failures, each with a `Fix:` line;
- the flags `--config` and `--root`;
- a bin that checks its environment before it loads its bundle.

For parts that need no configuration file or bin, use [`@microeinhundert/effect-kit`](../effect-kit/README.md). The package is private.

## Usage

Add the package as a devDependency and bundle its code and declarations into the `dist/` of the tool. Describe the tool once as a `KitTool`. The package uses it for names and messages:

```ts
import { configFlag, configModule, configPathIn, type KitTool } from '@microeinhundert/kit-foundation';

const TOOL: KitTool = {
  checkCommand: 'demo-kit config check',
  configName: 'demo.config',
  configNoun: 'demo configuration',
  constructorNoun: 'rule constructor',
  entryNoun: 'rule',
  missingConfigFix: (candidates) => `Create ${candidates.typescript} or ${candidates.json}.`,
  name: 'demo-kit',
  tightenings: 'add rules and narrow their allows',
};

const ConfigFlag = configFlag(TOOL); // --config
const readConfig = configModule(TOOL, DemoConfigSchema); // a file's default export or JSON, decoded
const configFile = configPathIn(TOOL, root, flag); // the flagged file, or <configName>.ts or .json in root
```

The `src/app/cli.ts` of the tool reports every failure on standard error and ends the process after its answer:

```ts
program.pipe(
  withFailureReport, // a failure the command line did not print, and every defect
  Effect.provide(appLayer.pipe(withLayerFailureReport)), // a layer that could not be built
  NodeRuntime.runMain({
    disableErrorReporting: true, // runMain's own report would go to standard output
    teardown: exitingTeardown(Runtime.defaultTeardown, exitProcess), // ends on every code, once both outputs have flushed
  }),
);
```

`effecttsgo/strict-effect-provide` requires the provide directly before `runMain`. Thus `withFailureReport` is inside it and does not see a failure of the layer. `withLayerFailureReport` reports that failure.

## Reference

Each export is documented where it is declared. These rules hold for more than one export:

- If a configuration hangs or throws while it loads, the command does not hang or crash. After 5 seconds it fails with `ConfigUnloadable` and a fix.
- A path in an entry that starts with `./` or `../` counts from the folder of the configuration file that declares it. Every other path counts from the tool's own folder.
- `exitingTeardown` ends the process when both outputs are flushed, so a slow reader gets the whole answer. If the reader is gone, the wait ends. A reader that never reads holds the process, as with any tool.

The other entries are separate, so a module loads only what it needs:

- **`./supported-environment`, `./compile-cache` and `./load-failure`** import nothing. The bin runs them on any version of Node.js, before Effect loads.
- **`./command-reference`** is only for a tool that generates a reference. It keeps `effect/cli` out of the others.
- **`./kit-launcher`** is what the committed `bin/<tool>.mjs` of a tool runs.

`./kit-launcher` uses the first of these that it finds:

1. `dist/cli.mjs`.
2. `src/app/bin.ts`, under the export condition `microeinhundert-source`, if the package contains `src/`.
3. A report that names the build to run.

`MICROEINHUNDERT_SOURCE=true` runs the source and does not try `dist/`. A tool ships a copy as `bin/kit-launcher.mjs`, because a published tool installs without this package. The `kit-launchers` Check of the repository keeps every copy equal to `src/app/kit-launcher.mjs`.

## Development

The tests use an example tool, `demo-kit`. Contributors read [`AGENTS.md`](AGENTS.md).
