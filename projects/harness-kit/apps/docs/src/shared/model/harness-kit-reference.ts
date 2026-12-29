import { ReferenceCommandSchema, ReferenceFlagSchema } from '@microeinhundert/docs/generators';
import { Schema } from 'effect';

/**
 * A top-level key of the configuration, with its JSON Schema.
 */
const ConfigKeySchema = Schema.Struct({
  name: Schema.String,
  required: Schema.Boolean,
  schema: Schema.Json,
});

/**
 * A list a built-in Policy's rule has with no options, `null` when it needs options or leaves the list out.
 */
const RuleListSchema = Schema.NullOr(Schema.String.pipe(Schema.Array));

/**
 * A built-in Policy, as its constructor describes it.
 */
const PolicySchema = Schema.Struct({
  agentTypes: RuleListSchema,
  events: RuleListSchema,
  failMode: Schema.String,
  name: Schema.String,
  options: Schema.Json,
  timeoutMillis: Schema.Finite,
  tools: RuleListSchema,
});

/**
 * A built-in Policy.
 */
export type ReferencePolicy = typeof PolicySchema.Type;

/**
 * A formatter preset of `format-on-edit`.
 */
const FormatterPresetSchema = Schema.Struct({
  globs: Schema.String.pipe(Schema.Array),
  missingHint: Schema.NullOr(Schema.String),
  name: Schema.String,
  run: Schema.String.pipe(Schema.Array),
  whenFiles: Schema.String.pipe(Schema.Array),
  wrapIf: Schema.NullOr(
    Schema.Struct({
      file: Schema.String,
      prefix: Schema.String.pipe(Schema.Array),
    }),
  ),
});

/**
 * A formatter preset.
 */
export type ReferenceFormatterPreset = typeof FormatterPresetSchema.Type;

/**
 * A linter preset of `lint-on-stop`: what a formatter preset holds, the shape its
 * findings have, the exit codes that say it found something, what the project must have
 * for it, and the changed files besides its own that run it again after it passed.
 */
const LinterPresetSchema = Schema.Struct({
  ...FormatterPresetSchema.fields,
  findings: Schema.NullOr(Schema.String),
  findingsExitCodes: Schema.NullOr(Schema.Array(Schema.Int)),
  needs: Schema.NullOr(Schema.String),
  rerunOn: Schema.String.pipe(Schema.Array),
});

/**
 * A linter preset.
 */
export type ReferenceLinterPreset = typeof LinterPresetSchema.Type;

/**
 * A permission preset: the name the package exports it under and the rules it holds.
 */
const PermissionPresetSchema = Schema.Struct({
  name: Schema.String,
  rules: Schema.String.pipe(Schema.Array),
});

/**
 * A permission preset.
 */
export type ReferencePermissionPreset = typeof PermissionPresetSchema.Type;

/**
 * What reads a finding shape a linter of `lint-on-stop` may name: the shape's name and what it shows once.
 */
const FindingReaderSchema = Schema.Struct({
  name: Schema.String,
  shows: Schema.String,
});

/**
 * What reads a finding shape.
 */
export type ReferenceFindingReader = typeof FindingReaderSchema.Type;

/**
 * The request and response of one operation, as JSON Schemas.
 */
const OperationMessagesSchema = Schema.Struct({
  request: Schema.Json,
  response: Schema.Json,
});

/**
 * The reference harness-kit's build writes into `dist/reference.json` (`tooling/reference/` of
 * the kit): the command line, the configuration's keys, the protocol's JSON Schemas as
 * `harness-kit protocol schema` prints them, the built-in Policies, the presets and the finding
 * shapes, all read from the kit's code. The docs site generates its reference pages from it.
 */
const HarnessKitReferenceSchema = Schema.Struct({
  adapters: Schema.String.pipe(Schema.Array),
  commands: Schema.Array(ReferenceCommandSchema),
  configuration: Schema.Struct({
    keys: Schema.Array(ConfigKeySchema),
    schema: Schema.Json,
  }),
  findingReaders: Schema.Array(FindingReaderSchema),
  globalFlags: Schema.Array(ReferenceFlagSchema),
  policies: Schema.Array(PolicySchema),
  presets: Schema.Struct({
    formatter: Schema.Array(FormatterPresetSchema),
    linter: Schema.Array(LinterPresetSchema),
    permissions: Schema.Array(PermissionPresetSchema),
  }),
  protocol: Schema.Struct({
    contracts: Schema.Record(Schema.String, Schema.Record(Schema.String, OperationMessagesSchema)),
    protocol: Schema.Finite,
    refusal: Schema.Json,
  }),
});

/**
 * The reference the docs site's reference pages are generated from.
 */
export type HarnessKitReference = typeof HarnessKitReferenceSchema.Type;

/**
 * Reads `dist/reference.json` of harness-kit.
 */
export const decodeHarnessKitReference = Schema.decodeEffect(Schema.fromJsonString(HarnessKitReferenceSchema));
