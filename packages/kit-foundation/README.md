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

The main entry holds:

- `KitTool`, the tool's names and wording, and `configFileNames`.
- `ConfigNotFound`, `ConfigUnloadable`, `ConfigInvalid` and `ConfigLoosened`, each `{ files, fix, message }`; `invalidConfig` and `loosenedConfig` build the failures of one `ConfigFile`, worded from the tool; `withFixLine` words `<message>\nFix: <fix>`.
- `configPathIn`: the `--config` file, or the one of the two names in a folder; both or neither fail.
- `configModule`: loads a TypeScript module's default export or a JSON file and decodes it, refusing unknown keys.
- `loadChain`: follows `extend` relative to each file and refuses a loop. Reading, rooting, extending and owning a file stay with the caller.
- `withLoadDeadline` and `CONFIG_LOAD_DEADLINE` (5 s): a loading that dies or outlasts the deadline fails as `ConfigUnloadable` with a fix, so a hanging or throwing configuration never holds or crashes the command.
- `resolveDeclaredPath`: an option's path, `./` and `../` from the folder of the configuration file that declares it, any other from the tool's own folder; `isConfigRelative`; `relativeFileLoosenings`: an extending entry that repeats such a path from another folder.
- Entries by id: `requireUniqueIds`, `mergeEntries`, `overriddenEntries` and `requireConstructor`; `entryConstructor` defines a constructor's `name`, `options`, `defaultId` and `loosenings`, its options decoded with unknown keys refused.
- An entry's `hint` placeholders (`{name}`): `unknownPlaceholders`, `mentionsPlaceholder` and `bracedPlaceholders` for a message, and `filledPlaceholders`, which fills them in one pass, so a value is never expanded again.
- `configFlag` and `rootFlag`.
- `manifestEnvironmentDrift(environment, manifest)` lists where a tool's `package.json` (`os`, `engines.node`) and the environment its bin checks (`./supported-environment`, below) disagree, one sentence each, none where they name the same platforms and the same oldest Node.js. A tool's test can assert none over its own manifest.
- `withFailureReport` and `writeUnreportedCause` write a cause the command line did not print on standard error; `withLayerFailureReport` does so for the entry point's layer. `LOGS_ON_STANDARD_ERROR`, merged into that layer, keeps the logs off a standard output that holds an answer alone.
- `exitingTeardown` and `exitProcess` end the process with the teardown's code once standard output and standard error have flushed, success and failure alike, so a slow reader gets a long answer whole. A reader that has gone ends the wait; one that never reads holds the process, as it holds any tool.

Further entries, kept apart so that a module importing one loads only what it needs:

- `./command-reference`: `commandReferences`, every command of a tool's `effect/cli` tree as its `--help` shows it, each flag with its negated form too (`--no-<flag>`, or the name the flag gives it, `null` for a flag without one) and whether it is on by default, for generating a command-line reference. It stays out of the main entry, so a module that imports it never loads `effect/cli`.
- `./json-printer`: `printJson` runs a program as a Node entry point that prints its value as JSON on standard output and nothing else, every log and failure on standard error.
- `./supported-environment`: `unsupportedEnvironment`, the platform and Node check and its message, which says how to get the right Node where only that is wrong. It imports nothing, so an old Node runs it.
- `./compile-cache`: `enableCompileCache`, Node's compile cache in `node_modules/.cache/<tool>` of the bundle's package. It imports nothing.
- `./load-failure`: `loadFailureText`, what the import of a tool's program rejected with, as text for the bin's report. It never throws, whatever the program threw as it loaded, so the bin ends with its own exit code. It imports nothing, since Effect may be what did not load.
- `./effect/platform-node`: the `@effect/platform-node` modules a tool re-exports, without the network ones.
- `./kit-launcher`: `launchKit({ build, failureExitCode, name })`, what a tool's committed stand-in `bin/<tool>.mjs` runs: `dist/cli.mjs`, else `src/app/bin.ts` under the export condition `microeinhundert-source` where the package holds `src/` (with a note naming the build), else a report with the build to run and the exit code. `MICROEINHUNDERT_SOURCE=true` runs the source without trying `dist/`. On a Node older than the `engines.node` of the tool's manifest it runs no source and names no build, but says which version the tool needs, which it found and how to get the right one; a built `dist/cli.mjs` answers for itself there (`./supported-environment`). It imports only Node builtins, since it runs before the install builds anything, and a tool ships a copy of it as `bin/kit-launcher.mjs` (imported as `#bin/kit-launcher.mjs`), since a published tool installs without this package; the repository's `kit-launchers` Check keeps every copy equal to `src/app/kit-launcher.mjs`.

## Development

The tests use a stand-in tool, `demo-kit`. Contributor notes are in [`AGENTS.md`](AGENTS.md).
