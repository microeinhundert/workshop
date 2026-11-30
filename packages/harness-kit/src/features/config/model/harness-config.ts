import { Predicate, Schema } from 'effect';

import { HookEventSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { FailModeSchema, type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';

/**
 * The name a Policy constructor is known by in a configuration entry's `use`, such as `command`.
 */
export const PolicyConstructorNameSchema = Schema.NonEmptyString.pipe(Schema.brand('PolicyConstructorName'));

/**
 * The name of a Policy constructor.
 */
export type PolicyConstructorName = typeof PolicyConstructorNameSchema.Type;

/**
 * A configuration entry that builds a Policy with one of the kit's constructors, as data a JSON configuration can hold
 * too:
 *
 * - `use`: the constructor's name.
 * - `id`: the Policy's id, unique in the configuration; an entry of a configuration that `extend`s another one with the
 *   id of one of its Policies tightens that Policy.
 * - `failMode`, `timeoutMillis`: override the constructor's defaults.
 * - `options`: the constructor's options, which it decodes.
 */
export const PolicyEntrySchema = Schema.Struct({
  failMode: Schema.optionalKey(FailModeSchema),
  id: PolicyIdSchema,
  options: Schema.optionalKey(Schema.Json),
  timeoutMillis: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0))),
  use: PolicyConstructorNameSchema,
});

/**
 * A configuration entry that names a constructor.
 */
export type PolicyEntry = typeof PolicyEntrySchema.Type;

/**
 * Whether a value is a Policy's `run`: any function, since a function's type cannot be checked when it runs.
 */
const isPolicyRun = (value: unknown): value is Policy['run'] => {
  return Predicate.isFunction(value);
};

/**
 * A Policy written in code and placed in a TypeScript configuration beside the entries that name constructors.
 */
export const CustomPolicySchema = Schema.Struct({
  agentTypes: Schema.String.pipe(Schema.Array, Schema.optionalKey),
  events: Schema.Array(HookEventSchema),
  failMode: FailModeSchema,
  id: PolicyIdSchema,
  run: Schema.declare(isPolicyRun, {
    title: 'a function from a hook call to an Effect of a Decision',
  }),
  timeout: Schema.Duration,
  tools: Schema.String.pipe(Schema.Array, Schema.optionalKey),
});

/**
 * One configuration entry: a constructor's entry or a Policy written in code.
 */
export const ConfigEntrySchema = Schema.Union([PolicyEntrySchema, CustomPolicySchema]);

/**
 * One configuration entry.
 */
export type ConfigEntry = typeof ConfigEntrySchema.Type;

/**
 * An adapter the configuration names, an executable that speaks the kit's protocol (`<executable> <operation>`):
 *
 * - `executable`: its path, relative to the configuration's folder when it starts with `.`, else a program on `PATH`
 *   or an absolute path.
 * - `timeoutMillis`: how long one call may take; 10 seconds when absent.
 */
export const ExternalAdapterEntrySchema = Schema.Struct({
  executable: Schema.NonEmptyString,
  timeoutMillis: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0))),
});

/**
 * An adapter the configuration names, an executable of the protocol.
 */
export type ExternalAdapterEntry = typeof ExternalAdapterEntrySchema.Type;

/**
 * The kit's own adapters, which run in process: `github` (the forge or the GitHub Issues tracker) and `jira` (the
 * tracker).
 */
export const BuiltInAdapterNameSchema = Schema.Literals(['github', 'jira']);

/**
 * The name of one of the kit's own adapters.
 */
export type BuiltInAdapterName = typeof BuiltInAdapterNameSchema.Type;

/**
 * One of the kit's own adapters chosen for a contract (`forge` or `tracker`): `use` names it and `options` configure
 * it, decoded by the adapter when the configuration loads (`github` takes `repository`, `timeoutMillis`, and
 * `finishMarker` as the forge or `statuses` and `mcpWriteTools` as the tracker; `jira` takes `JiraConfigSchema`).
 */
export const BuiltInAdapterEntrySchema = Schema.Struct({
  options: Schema.Json,
  use: BuiltInAdapterNameSchema,
});

/**
 * One of the kit's own adapters as the configuration names it.
 */
export type BuiltInAdapterEntry = typeof BuiltInAdapterEntrySchema.Type;

/**
 * An adapter as the configuration names it: an executable of the protocol, or, for `forge` and `tracker`, one of the
 * kit's own.
 */
export const AdapterEntrySchema = Schema.Union([ExternalAdapterEntrySchema, BuiltInAdapterEntrySchema]);

/**
 * An adapter as the configuration names it.
 */
export type AdapterEntry = typeof AdapterEntrySchema.Type;

/**
 * A harness configuration, the default export of `harness.config.ts` or the content of `harness.config.json`:
 *
 * - `adapters`: the adapters by name, each an executable that answers `capabilities`, or, for the `forge` and the
 *   `tracker` the Policies read, one of the kit's own (`{ use: 'github' | 'jira', options }`); a configuration that
 *   extends another may add adapters but not change one of its.
 * - `extend`: the path of a central configuration, relative to this file, that this one tightens: its Policies all
 *   stay, an entry with the id of one of them may only tighten it, and the other entries add Policies.
 * - `policies`: the entries, in the order their Decisions merge in.
 *
 * Any other key is an error, so a misspelt key does not pass unnoticed.
 */
export const HarnessConfigSchema = Schema.Struct({
  adapters: Schema.optionalKey(Schema.Record(Schema.String, AdapterEntrySchema)),
  extend: Schema.optionalKey(Schema.NonEmptyString),
  policies: Schema.Array(ConfigEntrySchema),
});

/**
 * A decoded harness configuration.
 */
export type HarnessConfig = typeof HarnessConfigSchema.Type;

/**
 * A harness configuration as it is written.
 */
export type HarnessConfigInput = typeof HarnessConfigSchema.Encoded;

/**
 * Decodes a loaded configuration module's default export or a parsed JSON configuration, refusing unknown keys.
 */
export const decodeHarnessConfig = Schema.decodeUnknownEffect(HarnessConfigSchema, {
  onExcessProperty: 'error',
});

/**
 * Whether a configuration entry names a constructor rather than being a Policy written in code.
 */
export const isPolicyEntry = Schema.is(PolicyEntrySchema);

/**
 * Types a harness configuration where it is written: `export default defineConfig({ policies: [ … ] })` in
 * `harness.config.ts`. The configuration is decoded when the hook loads it.
 */
export const defineConfig = (config: HarnessConfigInput) => {
  return config;
};
