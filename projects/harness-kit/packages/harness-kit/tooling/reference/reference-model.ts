import { commandReferences } from '@microeinhundert/kit-foundation/command-reference';
import { Array, Duration, Effect, Function, Match, Option, pipe, Predicate, Record, Result, Schema, SchemaAST, Struct, Tuple } from 'effect';

import { harnessKitCommand } from '#src/app/cli/harness-kit-command.ts';
import { PROTOCOL_CONTRACTS } from '#src/app/cli/protocol-command.ts';
import { COMMAND_PRESETS, PACKAGE_MANAGER_TABLES } from '#src/features/command/model/command-presets.ts';
import { type CommandPresetName, CommandPresetNameSchema, type CommandTable, CommandTableSchema } from '#src/features/command/model/command-table.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { BuiltInAdapterNameSchema, HarnessConfigSchema } from '#src/features/config/model/harness-config.ts';
import type { PolicyConstructor, PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import { formatterOf, type FormatterPresetName, FormatterPresetNameSchema } from '#src/features/format/model/formatter.ts';
import { GIT_CONVENTIONS } from '#src/features/git/model/git-conventions.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { protocolSchemas, type StandaloneJsonSchema, standaloneSchema } from '#src/shared/model/protocol-schema.ts';

/**
 * A top-level key of the configuration: its name, whether a configuration must write it, and its JSON Schema.
 */
export interface ConfigKeyReference {
  readonly name: string;
  readonly required: boolean;
  readonly schema: unknown;
}

/**
 * Reads the properties and the required keys of an object's JSON Schema.
 */
const decodeObjectSchema = Schema.decodeUnknownEffect(
  Schema.Struct({
    properties: Schema.Record(Schema.String, Schema.Unknown),
    required: Schema.String.pipe(Schema.Array, Schema.optionalKey),
  }),
);

/**
 * The configuration: its JSON Schema and each of its top-level keys, in the Schema's order.
 */
const configurationReference = Effect.gen(function* () {
  const schema = standaloneSchema(HarnessConfigSchema);
  const { properties, required = [] } = yield* decodeObjectSchema(schema);

  const keys = Array.map(Record.toEntries(properties), ([name, keySchema]): ConfigKeyReference => {
    return {
      name,
      required: Array.contains(required, name),
      schema: keySchema,
    };
  });

  return {
    keys,
    schema,
  };
});

/**
 * A built-in Policy: the constructor's name, its default fail mode and timeout, the id it is on by default under (none
 * when only an entry that names it turns it on), the events, tools and agent types it runs for with no options (none
 * when it needs options, or matches every tool or agent type), and the JSON Schema of its options.
 */
export interface PolicyReference {
  readonly agentTypes: null | readonly string[];
  readonly defaultId: null | PolicyId;
  readonly events: null | readonly string[];
  readonly failMode: string;
  readonly name: string;
  readonly options: StandaloneJsonSchema;
  readonly timeoutMillis: number;
  readonly tools: null | readonly string[];
}

/**
 * A list of the rule a constructor builds with no options, none when it needs options or leaves the list out.
 */
const ruleList = (rule: Option.Option<PolicyRule>, list: (built: PolicyRule) => readonly string[] | undefined) => {
  return pipe(
    rule,
    Option.flatMap((built) => {
      return Option.fromUndefinedOr(list(built));
    }),
    Option.getOrNull,
  );
};

/**
 * The JSON Schema of a constructor's options, read for its options' schemas.
 */
const decodeOptionsJsonSchema = Schema.decodeUnknownOption(
  Schema.StructWithRest(
    Schema.Struct({
      properties: Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Unknown)),
    }),
    [Schema.Record(Schema.String, Schema.Unknown)],
  ),
);

/**
 * The value an entry that leaves an option out gets, as an entry would write it: the option's Schema alone decodes an
 * empty object to it (`withDecodingDefaultKey`) and encodes it back; none for an option without a default.
 */
const optionDefault = (signature: SchemaAST.PropertySignature) => {
  const alone = Schema.make<Schema.Codec<Schema.Json, Schema.Json>>(new SchemaAST.Objects([signature], []));
  const decodeAlone = Schema.decodeOption(alone);
  const encodeAlone = Schema.encodeOption(alone);

  return pipe(decodeAlone({}), Option.flatMap(encodeAlone), Option.flatMap(Option.liftPredicate(Predicate.isObject)), Option.flatMap(Record.get(globalThis.String(signature.name))));
};

/**
 * The defaults of a constructor's options by name: those its options Schema decodes an empty object to.
 */
const optionDefaults = (options: Schema.Top) => {
  if (!SchemaAST.isObjects(options.ast)) {
    return {};
  }

  return Record.fromEntries(
    Array.filterMap(options.ast.propertySignatures, (signature) => {
      return Result.fromOption(
        Option.map(optionDefault(signature), (value) => {
          return Tuple.make(globalThis.String(signature.name), value);
        }),
        Function.constVoid,
      );
    }),
  );
};

/**
 * The JSON Schema of a constructor's options, each option with its description (its Schema's `description`
 * annotation) and the default an entry that leaves it out gets, which the Schema holds as a decoding default rather
 * than as an annotation, so it cannot drift from what the kit decodes.
 */
const optionsReference = (options: Schema.Top): StandaloneJsonSchema => {
  const schema = standaloneSchema(options);
  const defaults = optionDefaults(options);

  return Option.match(decodeOptionsJsonSchema(schema), {
    onNone: Function.constant(schema),
    onSome: (read) => {
      return {
        ...schema,
        properties: Record.map(read.properties, (option, name) => {
          return Option.match(Record.get(defaults, name), {
            onNone: Function.constant(option),
            onSome: (value) => {
              return {
                ...option,
                default: value,
              };
            },
          });
        }),
      };
    },
  });
};

/**
 * A built-in Policy as its constructor describes it.
 */
const policyReference = (constructor: PolicyConstructor): PolicyReference => {
  const rule = Result.getSuccess(constructor.requireRule({}));

  return {
    agentTypes: ruleList(rule, Struct.get('agentTypes')),
    defaultId: Option.getOrNull(constructor.defaultId),
    events: ruleList(rule, Struct.get('events')),
    failMode: constructor.failMode,
    name: constructor.name,
    options: optionsReference(constructor.options),
    timeoutMillis: Duration.toMillis(constructor.timeoutFor({})),
    tools: ruleList(rule, Struct.get('tools')),
  };
};

/**
 * Writes a command table as a configuration writes it.
 */
const encodeCommandTable = Schema.encodeEffect(CommandTableSchema);

/**
 * A command preset: its name and the command tables it gives (`package-manager` those of every package manager, of
 * which it refuses all but the project's own).
 */
export interface CommandPresetReference {
  readonly name: CommandPresetName;
  readonly tables: readonly (typeof CommandTableSchema.Encoded)[];
}

/**
 * The tables of a command preset.
 */
const presetTables = (name: CommandPresetName): readonly CommandTable[] => {
  return Match.value(name).pipe(
    Match.when('package-manager', () => {
      return Array.map(PACKAGE_MANAGER_TABLES.toEntries(), ([, table]) => {
        return table;
      });
    }),
    Match.when(COMMAND_PRESETS.isKey, (preset) => {
      return [COMMAND_PRESETS.get(preset)];
    }),
    Match.exhaustive,
  );
};

/**
 * A command preset with its tables as a configuration writes them.
 */
const commandPresetReference = Effect.fn('commandPresetReference')(function* (name: CommandPresetName) {
  const tables = yield* Effect.forEach(
    presetTables(name),
    (table) => {
      return encodeCommandTable(table);
    },
    {
      concurrency: 1,
    },
  );

  const reference: CommandPresetReference = {
    name,
    tables,
  };

  return reference;
});

/**
 * A formatter preset of `format-on-edit`: the files it takes, its command (`{file}` for the edited file), the file
 * without which it is skipped, and what its note says when the program is missing.
 */
export interface FormatterPresetReference {
  readonly globs: readonly string[];
  readonly missingHint: null | string;
  readonly name: FormatterPresetName;
  readonly run: readonly string[];
  readonly whenFile: null | string;
}

/**
 * A formatter preset as `format-on-edit` expands it.
 */
const formatterReference = (name: FormatterPresetName): FormatterPresetReference => {
  const formatter = formatterOf({
    preset: name,
  });

  return {
    globs: formatter.globs,
    missingHint: Option.getOrNull(formatter.missingHint),
    name,
    run: formatter.run,
    whenFile: Option.getOrNull(formatter.whenFile),
  };
};

/**
 * Every preset: the command tables of `command-policy`, the formatters of `format-on-edit`, and the git conventions, a
 * list of entries a configuration spreads into its `policies`.
 */
const presetsReference = Effect.gen(function* () {
  const command = yield* Effect.forEach(CommandPresetNameSchema.literals, commandPresetReference, {
    concurrency: 1,
  });

  return {
    command,
    formatter: Array.map(FormatterPresetNameSchema.literals, formatterReference),
    gitConventions: GIT_CONVENTIONS,
  };
});

/**
 * Everything the docs site's reference pages are generated from, read from the kit's code: the command line, the
 * configuration's Schema, the protocol's JSON Schemas as `harness-kit protocol schema` prints them, the built-in
 * Policies and the presets. Nothing in it is written by hand, so the pages cannot drift from the code.
 */
export const referenceModel = Effect.gen(function* () {
  const commands = yield* commandReferences(harnessKitCommand);
  const root = yield* Effect.fromOption(Array.head(commands));
  const configuration = yield* configurationReference;
  const presets = yield* presetsReference;

  return {
    adapters: BuiltInAdapterNameSchema.literals,
    commands,
    configuration,
    globalFlags: root.globalFlags,
    policies: Array.map(BUILT_IN_CONSTRUCTORS, policyReference),
    presets,
    protocol: protocolSchemas(PROTOCOL_CONTRACTS),
  };
});

/**
 * The reference the docs site's pages are generated from.
 */
export type HarnessKitReference = Effect.Success<typeof referenceModel>;
