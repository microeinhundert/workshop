# @microeinhundert/kit-foundation

The configuration and command-line machinery of a configurable command-line tool. Such a tool has a `<tool>.config.ts` or `.json` at the repository root, entries that name a constructor by `use`, an `extend` chain that may only tighten, the same four configuration failures with a `Fix:` line (a loading that dies or does not finish within 5 s is unloadable), the `--config` and `--root` flags, and a bin that checks its environment before it loads its bundle. This package holds the parts of that which are the same in every such tool. A tool describes itself once as a `KitTool`, and the package uses it for names and wording. What any program can use without a configuration file or a kit's bin, such as an answer that fails closed or the words of a failure's cause, is [`@microeinhundert/effect-kit`](../effect-kit/README.md)'s.

The package is private and never a runtime dependency. A tool lists it as a devDependency and bundles it into its `dist/`, code and declarations.

## Usage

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

A tool's `src/app/cli.ts` reports every failure on standard error and ends once it has answered:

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

`effecttsgo/strict-effect-provide` wants the provide right before `runMain`, so `withFailureReport` sits inside it and never sees the layer's build; `withLayerFailureReport` reports that.

## Reference

Every export is documented where it is declared. What more than one of them rests on:

- A configuration that hangs or throws as it loads never holds or crashes the command: after 5 seconds it fails as `ConfigUnloadable`, with a fix.
- A path an entry declares counts from the folder of the configuration file that declares it where it starts with `./` or `../`, and from the tool's own folder otherwise.
- `exitingTeardown` ends the process once both outputs have flushed, so a slow reader gets a long answer whole. A reader that has gone ends the wait; one that never reads holds the process, as it holds any tool.

The entries beside the main one are kept apart so that a module loads only what it needs. `./supported-environment`, `./compile-cache` and `./load-failure` import nothing, since the bin runs them on whatever Node starts it, before Effect loads. `./command-reference` keeps `effect/cli` out of whoever does not generate a reference.

`./kit-launcher` is what a tool's committed stand-in `bin/<tool>.mjs` runs: `dist/cli.mjs`, else `src/app/bin.ts` under the export condition `microeinhundert-source` where the package holds `src/`, else a report with the build to run. `MICROEINHUNDERT_SOURCE=true` runs the source without trying `dist/`. A tool ships a copy of it as `bin/kit-launcher.mjs`, since a published tool installs without this package; the repository's `kit-launchers` Check keeps every copy equal to `src/app/kit-launcher.mjs`.

## Development

The tests use a stand-in tool, `demo-kit`. Contributor notes are in [`AGENTS.md`](AGENTS.md).
