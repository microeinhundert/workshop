import type { CheckSchema } from '#src/features/check/model/check.ts';
import type { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import type { CheckConstructor } from '#src/features/config/model/check-constructor.ts';
import type { CheckEntrySchema, WorkspaceChecksConfigInput } from '#src/features/config/model/workspace-checks-config.ts';

/**
 * The entry a constructor builds its Check from, as a configuration writes it: `use` names the constructor and
 * `options` are typed by its options Schema, as written (a default an entry may leave out is optional).
 */
export type ConstructorEntryInput<Constructor> =
  Constructor extends CheckConstructor<infer Name, infer Options>
    ? Omit<typeof CheckEntrySchema.Encoded, 'options' | 'use'> & {
        readonly options?: Options;
        readonly use: Name;
      }
    : never;

/**
 * An entry that names one of the package's constructors, as `defineConfig` types it: its `options` typed by its `use`.
 */
export type CheckEntryInput = ConstructorEntryInput<(typeof BUILT_IN_CONSTRUCTORS)[number]>;

/**
 * An entry of a configuration's `checks` as a configuration of the given constructors types it: an entry of one of
 * them ({@link ConstructorEntryInput}) or a Check written in code.
 */
export type ConfigEntryInputOf<Constructor> = ConstructorEntryInput<Constructor> | typeof CheckSchema.Encoded;

/**
 * An entry of a configuration's `checks` as `defineConfig` types it: an entry of one of the package's constructors or
 * a Check written in code.
 */
export type ConfigEntryInput = ConfigEntryInputOf<(typeof BUILT_IN_CONSTRUCTORS)[number]>;

/**
 * A workspace-checks configuration as `defineConfig` types it: as written (`WorkspaceChecksConfigInput`), with each
 * entry typed by {@link ConfigEntryInput}.
 */
export type ConfigInput = Omit<WorkspaceChecksConfigInput, 'checks'> & {
  readonly checks: readonly ConfigEntryInput[];
};

/**
 * Types a workspace-checks configuration where it is written: `export default defineConfig({ checks: [ … ] })` in
 * `workspace-checks.config.ts`. An entry's `options` are typed by the options Schema of the constructor its `use`
 * names, so the editor completes them and the type check refuses a wrong shape before the configuration loads, which
 * decodes it again.
 */
export const defineConfig = (config: ConfigInput): ConfigInput => {
  return config;
};
