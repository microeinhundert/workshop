/**
 * `@microeinhundert/workspace-checks`: the library a configuration, a repository's own Checks and a test runner import,
 * each module named once: `defineConfig` and `checkConstructor` to write a configuration and its Checks, `configPath`
 * and `loadConfig` to find and load one as the command line does, `runChecks` and `syncBaseline` to run it, the
 * failures they fail with, and the Schemas and types of the configuration, its entries, Checks, Violations and results.
 */

export { BaselineInvalid } from '#src/features/baseline/api/baseline-failures.ts';

export { syncBaseline } from '#src/features/baseline/lib/baseline-sync.ts';

export { type Baseline, type BaselineComparison, type BaselineEntry, BaselineEntrySchema, BaselineSchema } from '#src/features/baseline/model/baseline.ts';

export { DEFAULT_BASELINE, runChecks, type RunOptions } from '#src/features/check/lib/check-run.ts';

export { ChecksUnknown } from '#src/features/check/model/check-failures.ts';

export { type CheckReport, CheckReportSchema } from '#src/features/check/model/check-report.ts';

export { type Check, type CheckContext, type CheckId, CheckIdSchema, type CheckRun, CheckSchema, type CheckServices, type Finding, FindingSchema, type Violation, ViolationSchema } from '#src/features/check/model/check.ts';

export { CONFIG_FILE_NAMES, type ConfigLookup, configPath } from '#src/features/config/lib/config-discovery.ts';

export { loadConfig, type LoadedConfig } from '#src/features/config/lib/config-loading.ts';

export { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';

export { type CheckConstructor, checkConstructor, type CheckConstructorDefinition, type ConstructedCheckEntry } from '#src/features/config/model/check-constructor.ts';

export { type ConfiguredEntry, ConfiguredEntrySchema } from '#src/features/config/model/configured-entry.ts';

export { type ConfigEntryInput, type ConfigInput, defineConfig } from '#src/features/config/model/define-config.ts';

export { NoOptionsSchema } from '#src/features/config/model/no-options.ts';

export { type Layout, LayoutSchema, type Names, NamesSchema, type Naming, NamingSchema, type ProjectFiles, ProjectFilesSchema, type RepositoryDescription, RepositoryDescriptionSchema } from '#src/features/config/model/repository-description.ts';

export { type CheckEntry, CheckEntrySchema, type ConfigEntry, ConfigEntrySchema, type WorkspaceChecksConfig, type WorkspaceChecksConfigInput, WorkspaceChecksConfigSchema } from '#src/features/config/model/workspace-checks-config.ts';

export { TrackedFilesUnlisted } from '#src/shared/api/tracked-file-failures.ts';

// oxlint-disable-next-line typescript/no-deprecated -- the deprecated alias is exported on purpose.
export { type TextFile, type TrackedFile } from '#src/shared/model/text-file.ts';

export { ConfigInvalid, ConfigLoosened, ConfigNotFound, ConfigUnloadable } from '@microeinhundert/kit-foundation';
