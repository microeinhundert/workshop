import { Schema } from 'effect';

/**
 * The id of a Policy, as the kit brands it.
 */
const PolicyIdSchema = Schema.NonEmptyString.pipe(Schema.brand('PolicyId'));

/**
 * A flag of a command, as its help shows it; `description` is empty when the flag has none.
 */
const FlagSchema = Schema.Struct({
  aliases: Schema.String.pipe(Schema.Array),
  description: Schema.String,
  name: Schema.String,
  required: Schema.Boolean,
  type: Schema.String,
});

/**
 * A flag of a command.
 */
export type ReferenceFlag = typeof FlagSchema.Type;

/**
 * A positional argument of a command, as its help shows it.
 */
const ArgumentSchema = Schema.Struct({
  description: Schema.String,
  name: Schema.String,
  required: Schema.Boolean,
  type: Schema.String,
  variadic: Schema.Boolean,
});

/**
 * A command of the command line: its words from `harness-kit` on, what it does, how it is called, its own flags and
 * arguments, and the names of its subcommands.
 */
const CommandSchema = Schema.Struct({
  arguments: Schema.Array(ArgumentSchema),
  description: Schema.String,
  flags: Schema.Array(FlagSchema),
  path: Schema.String.pipe(Schema.Array),
  subcommands: Schema.String.pipe(Schema.Array),
  usage: Schema.String,
});

/**
 * A command of the command line.
 */
export type ReferenceCommand = typeof CommandSchema.Type;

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
  defaultId: Schema.NullOr(PolicyIdSchema),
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
  whenFile: Schema.NullOr(Schema.String),
});

/**
 * A formatter preset.
 */
export type ReferenceFormatterPreset = typeof FormatterPresetSchema.Type;

/**
 * An entry of the git-conventions preset.
 */
const ConventionEntrySchema = Schema.Struct({
  id: PolicyIdSchema,
  use: Schema.String,
});

/**
 * The request and response of one operation, as JSON Schemas.
 */
const OperationMessagesSchema = Schema.Struct({
  request: Schema.Json,
  response: Schema.Json,
});

/**
 * The reference harness-kit's build writes into `dist/reference.json` (`tooling/reference/` of the kit): the command
 * line, the configuration's keys, the protocol's JSON Schemas as `harness-kit protocol schema` prints them, the
 * built-in Policies and the presets, all read from the kit's code. The docs site generates its reference pages from it.
 */
export const HarnessKitReferenceSchema = Schema.Struct({
  adapters: Schema.String.pipe(Schema.Array),
  commands: Schema.Array(CommandSchema),
  configuration: Schema.Struct({
    keys: Schema.Array(ConfigKeySchema),
    schema: Schema.Json,
  }),
  globalFlags: Schema.Array(FlagSchema),
  policies: Schema.Array(PolicySchema),
  presets: Schema.Struct({
    command: Schema.Array(
      Schema.Struct({
        name: Schema.String,
        tables: Schema.Json.pipe(Schema.Array),
      }),
    ),
    formatter: Schema.Array(FormatterPresetSchema),
    gitConventions: Schema.Array(ConventionEntrySchema),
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
