# @microeinhundert/kit-foundation

The configuration and command-line machinery of a configurable command-line tool. Such a tool has a `<tool>.config.ts` or `.json` at the repository root, entries that name a constructor by `use`, an `extend` chain that may only tighten, the same four configuration failures with a `Fix:` line (a loading that dies or does not finish within 5 s is unloadable), the `--config` and `--root` flags, and a bin that checks its environment before it loads its bundle. This package holds the parts of that which are the same in every such tool. A tool describes itself once as a `KitTool`, and the package uses it for names and wording. The decision and the line between this package and a tool are in the ADR that introduced it (#1372).

The package is private and never a runtime dependency. A tool lists it as a devDependency and bundles it into its `dist/`, both its code and its declarations (`deps.alwaysBundle` and `dts.alwaysBundle` of `vp pack`). Its declaration program reaches the sources through `paths`, because the declaration emit leaves out a file it resolves through `node_modules`.

## Using it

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
    teardown: exitingTeardown(Runtime.defaultTeardown, exitProcess), // ends on 0 too, once standard output has flushed
  }),
);
```

`effecttsgo/strict-effect-provide` wants the provide right before `runMain`, so `withFailureReport` sits inside it and never sees the layer's build; `withLayerFailureReport` reports that.

## What it holds

| Module                                       | What                                                                                                                                                                                                                                                                    |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `features/config/model/kit-tool.ts`          | `KitTool`, the tool's names and wording, and `configFileNames`                                                                                                                                                                                                          |
| `features/config/model/config-failures.ts`   | `ConfigNotFound`, `ConfigUnloadable`, `ConfigInvalid`, `ConfigLoosened`, each `{ files, fix, message }`                                                                                                                                                                 |
| `features/config/model/config-file.ts`       | `ConfigFile` and the invalid, unloadable and loosened failures of one file, worded from the tool                                                                                                                                                                        |
| `features/config/lib/config-discovery.ts`    | `configPathIn`: the `--config` file, or the one of the two names in a folder; both or neither fail                                                                                                                                                                      |
| `features/config/api/config-module.ts`       | `configModule`: loads a TypeScript module's default export or a JSON file and decodes it, refusing unknown keys                                                                                                                                                         |
| `features/config/lib/config-chain.ts`        | `loadChain`: follows `extend` relative to each file, refuses a loop, and leaves reading, rooting, extending and owning a file to the caller                                                                                                                             |
| `features/config/lib/load-deadline.ts`       | `withLoadDeadline`: a loading that dies or outlasts `CONFIG_LOAD_DEADLINE` (5 s) fails as `ConfigUnloadable` with a fix, so a hanging or throwing configuration never holds or crashes the command                                                                      |
| `features/config/lib/declared-paths.ts`      | `resolveDeclaredPath`: an option's path, `./` and `../` from the folder of the configuration file that declares it, any other from the tool's own folder; `isConfigRelative`; `relativeFileLoosenings`: an extending entry that repeats such a path from another folder |
| `features/config/model/config-entries.ts`    | entries by id: `requireUniqueIds`, `mergeEntries`, `overriddenEntries`, `requireConstructor`                                                                                                                                                                            |
| `features/config/model/hint-placeholders.ts` | an entry's `hint` placeholders (`{name}`): `placeholdersIn`, `unknownPlaceholders`, `mentionsPlaceholder`, `bracedPlaceholders` for a message, and `filledPlaceholders`, which fills them in one pass, so a value is never expanded again                               |
| `features/config/model/entry-constructor.ts` | `entryConstructor`: a constructor's `name`, `options`, `defaultId` and `loosenings`, its options decoded with unknown keys refused                                                                                                                                      |
| `app/cli/config-flags.ts`                    | `configFlag` and `rootFlag`                                                                                                                                                                                                                                             |
| `app/cli/command-reference.ts`               | `commandReferences` (`./command-reference`): every command of a tool's `effect/cli` tree as its `--help` shows it, for generating a command-line reference; kept out of the main entry, so a module that imports it never loads `effect/cli`                            |
| `app/cli/json-printer.ts`                    | `printJson` (`./json-printer`): runs a program as a Node entry point that prints its value as JSON on standard output and nothing else, every log and failure on standard error, for a kit's `tooling/reference/print-reference.ts`, whose output its docs decode       |
| `app/cli/failure-report.ts`                  | `withFailureReport` and `writeUnreportedCause`: a cause the command line did not print, on standard error; `withLayerFailureReport` for the entry point's layer                                                                                                         |
| `app/process-exit.ts`                        | `exitingTeardown` and `exitProcess`: end the process with the teardown's code once standard output has flushed, success included                                                                                                                                        |
| `shared/model/fix-line.ts`                   | `withFixLine`: `<message>\nFix: <fix>`                                                                                                                                                                                                                                  |
| `shared/model/cause-problem.ts`              | `causeProblem`: a failure or defect in a problem's words                                                                                                                                                                                                                |
| `app/supported-environment.ts`               | `unsupportedEnvironment` (`./supported-environment`): the platform and Node check and its message; imports nothing, so an old Node runs it                                                                                                                              |
| `app/compile-cache.ts`                       | `enableCompileCache` (`./compile-cache`): Node's compile cache in `node_modules/.cache/<tool>` of the bundle's package; imports nothing                                                                                                                                 |
| `app/effect-platform-node.ts`                | `./effect/platform-node`: the `@effect/platform-node` modules a tool re-exports, without the network ones                                                                                                                                                               |

The two modules that import nothing follow `PRE_EFFECT_MODULE_RULES` (`vite.config.ts`). A tool's bin runs them before it loads anything else.

## Checks

The tests (`npm test`) use a stand-in tool, `demo-kit` (`tests/helpers/demo-tool.ts`). The scripts are `fmt`, `lint`, `test`, `test:coverage` and `typecheck`. Coverage must stay at 90 %.
