import type { BuiltInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import type { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import type { CustomPolicySchema, HarnessConfigInput, PolicyEntrySchema } from '#src/features/config/model/harness-config.ts';

/**
 * The entry a built-in constructor builds its Policy from, as a configuration writes it: `use` names the constructor and
 * `options` are typed by its options Schema, as written (a default an entry may leave out is optional).
 */
type BuiltInEntryInput<Constructor> =
  Constructor extends BuiltInConstructor<infer Name, infer Options>
    ? Omit<typeof PolicyEntrySchema.Encoded, 'options' | 'use'> & {
        readonly options?: Options;
        readonly use: Name;
      }
    : never;

/**
 * An entry that names one of the kit's constructors, as `defineConfig` types it: its `options` typed by its `use`.
 */
export type PolicyEntryInput = BuiltInEntryInput<(typeof BUILT_IN_CONSTRUCTORS)[number]>;

/**
 * An entry of a configuration's `policies` as `defineConfig` types it: a built-in constructor's entry
 * ({@link PolicyEntryInput}) or a Policy written in code.
 */
export type ConfigEntryInput = PolicyEntryInput | typeof CustomPolicySchema.Encoded;

/**
 * A harness configuration as `defineConfig` types it: as written (`HarnessConfigInput`), with each entry typed by
 * {@link ConfigEntryInput}.
 */
export type ConfigInput = Omit<HarnessConfigInput, 'policies'> & {
  readonly policies: readonly ConfigEntryInput[];
};

/**
 * Types a harness configuration where it is written: `export default defineConfig({ policies: [ … ] })` in
 * `harness.config.ts`. An entry's `options` are typed by the options Schema of the constructor its `use` names, so the
 * editor completes them and the type check refuses a wrong shape (`disableEnvs: ['HUSKY=0']`) before the hook loads
 * the configuration, which decodes it again.
 */
export const defineConfig = (config: ConfigInput): ConfigInput => {
  return config;
};
