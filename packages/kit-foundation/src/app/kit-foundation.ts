/**
 * `@microeinhundert/kit-foundation`: the configuration and command-line machinery of the repository's configurable
 * kits, each module named once. The bin's own modules, which import nothing, are the `./supported-environment`,
 * `./compile-cache` and `./load-failure` subpaths, and the curated `@effect/platform-node` modules the
 * `./effect/platform-node` subpath.
 */

export { configFlag, rootFlag } from '#src/app/cli/config-flags.ts';

export { isUnreportedFailure, LOGS_ON_STANDARD_ERROR, withFailureReport, withLayerFailureReport, withMessageReport, writeUnreportedCause } from '#src/app/cli/failure-report.ts';

export type { ExitProcess } from '#src/app/flushed-exit.ts';

export { exitingTeardown, exitProcess } from '#src/app/process-exit.ts';

export { configModule } from '#src/features/config/api/config-module.ts';

export { type ChainSteps, type ExtendingConfigs, loadChain } from '#src/features/config/lib/config-chain.ts';

export { configPathIn } from '#src/features/config/lib/config-discovery.ts';

export { type DeclaringFolders, isConfigRelative, looseningResolvers, type OverriddenOptions, type PathBase, relativeFileLoosenings, resolveDeclaredPath } from '#src/features/config/lib/declared-paths.ts';

export { CONFIG_LOAD_DEADLINE, withLoadDeadline } from '#src/features/config/lib/load-deadline.ts';

export { type ConstructedEntry, type IdentifiedEntry, mergeEntries, type NamedConstructor, overriddenEntries, requireConstructor, requireUniqueIds } from '#src/features/config/model/config-entries.ts';

export { type ConfigFailure, ConfigInvalid, ConfigLoosened, ConfigNotFound, ConfigUnloadable } from '#src/features/config/model/config-failures.ts';

export type { ConfigFile } from '#src/features/config/model/config-file.ts';

export { invalidConfig, loosenedConfig } from '#src/features/config/model/config-refusals.ts';

export { type EntryConstructor, entryConstructor, type EntryConstructorDefinition, type LooseningResolvers, undecodableOptions } from '#src/features/config/model/entry-constructor.ts';

export { bracedPlaceholders, filledPlaceholders, mentionsPlaceholder, type PlaceholderValues, unknownPlaceholders } from '#src/features/config/model/hint-placeholders.ts';

export { type ConfigCandidates, configFileNames, type KitTool } from '#src/features/config/model/kit-tool.ts';

export { causeProblem } from '#src/shared/model/cause-problem.ts';

export { manifestEnvironmentDrift } from '#src/shared/model/environment-drift.ts';

export { type FixableFailure, withFixLine } from '#src/shared/model/fix-line.ts';
