import { commandReferences } from '@microeinhundert/kit-foundation/command-reference';
import { Array, Duration, Effect, Function, Option, pipe, Predicate, Record, Result, Schema, SchemaAST, Struct, Tuple } from 'effect';

import { harnessKitCommand } from '#src/app/cli/harness-kit-command.ts';
import { PROTOCOL_CONTRACTS } from '#src/app/cli/protocol-command.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { BuiltInAdapterNameSchema, HarnessConfigSchema } from '#src/features/config/model/harness-config.ts';
import type { PolicyConstructor, PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import { formatterOf } from '#src/features/format/model/configured-formatter.ts';
import { type FormatterPresetName, FormatterPresetNameSchema } from '#src/features/format/model/formatter-presets.ts';
import { linterOf } from '#src/features/lint/model/configured-linter.ts';
import { FINDING_READERS, type FindingReaderName } from '#src/features/lint/model/finding-readers.ts';
import { type LinterPresetName, LinterPresetNameSchema } from '#src/features/lint/model/linter-presets.ts';
import { PERMISSION_PRESETS } from '#src/features/permissions/model/permission-presets.ts';
import type { CommandPrefix, ProjectTool } from '#src/features/project-tool/model/project-tool.ts';
import { protocolSchemas, type StandaloneJsonSchema, standaloneSchema } from '#src/shared/model/protocol-schema.ts';

/**
 * A top-level key of the configuration: its name, whether a configuration must write it, and its JSON Schema.
 */
interface ConfigKeyReference {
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
 * A built-in Policy: the constructor's name, its default fail mode and timeout, the events, tools and agent types it
 * runs for with no options (none when it needs options, or matches every tool or agent type), and the JSON Schema of
 * its options.
 */
export interface PolicyReference {
  readonly agentTypes: null | readonly string[];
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

  return pipe(decodeAlone({}), Option.flatMap(encodeAlone), Option.flatMap(Option.liftPredicate(Predicate.isObject)), Option.flatMap(Record.get(String(signature.name))));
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
          return Tuple.make(String(signature.name), value);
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
    events: ruleList(rule, Struct.get('events')),
    failMode: constructor.failMode,
    name: constructor.name,
    options: optionsReference(constructor.options),
    timeoutMillis: Duration.toMillis(constructor.timeoutFor({})),
    tools: ruleList(rule, Struct.get('tools')),
  };
};

/**
 * What the kit knows of a tool a preset names: the files it takes, its command with the placeholders its Policy fills,
 * the prefix that command runs behind where a file is, the files without any of which the tool is skipped, and what the
 * message says when the program is missing.
 */
interface ToolReference {
  readonly globs: readonly string[];
  readonly missingHint: null | string;
  readonly run: readonly string[];
  readonly whenFiles: readonly string[];
  readonly wrapIf: CommandPrefix | null;
}

/**
 * A formatter preset of `format-on-edit`.
 */
interface FormatterPresetReference extends ToolReference {
  readonly name: FormatterPresetName;
}

/**
 * A linter preset of `lint-on-stop`, with the shape its findings have and the changed files besides its own that run it
 * again after it passed.
 */
interface LinterPresetReference extends ToolReference {
  readonly findings: FindingReaderName | null;
  readonly name: LinterPresetName;
  readonly rerunOn: readonly string[];
}

/**
 * A tool as its Policy expands it from a preset.
 */
const toolReference = (tool: ProjectTool): ToolReference => {
  return {
    globs: tool.globs,
    missingHint: Option.getOrNull(tool.missingHint),
    run: tool.run,
    whenFiles: tool.whenFiles,
    wrapIf: Option.getOrNull(tool.wrapIf),
  };
};

/**
 * A formatter preset as `format-on-edit` expands it.
 */
const formatterReference = (name: FormatterPresetName): FormatterPresetReference => {
  const formatter = formatterOf({
    preset: name,
  });

  return {
    ...toolReference(formatter),
    name,
  };
};

/**
 * A linter preset as `lint-on-stop` expands it.
 */
const linterReference = (name: LinterPresetName): LinterPresetReference => {
  const linter = linterOf({
    preset: name,
  });

  return {
    ...toolReference(linter),
    findings: Option.getOrNull(linter.findings),
    name,
    rerunOn: linter.rerunOn,
  };
};

/**
 * Every preset: the formatters of `format-on-edit`, the linters of `lint-on-stop`, and the permission rules a
 * configuration spreads into its `permissions`, each by the name the package exports it under.
 */
const presetsReference = {
  formatter: Array.map(FormatterPresetNameSchema.literals, formatterReference),
  linter: Array.map(LinterPresetNameSchema.literals, linterReference),
  permissions: Array.map(Record.toEntries(PERMISSION_PRESETS), ([name, rules]) => {
    return {
      name,
      rules,
    };
  }),
};

/**
 * Every finding shape a linter of `lint-on-stop` may name in `findings`, with what it shows once.
 */
const findingReadersReference = Array.map(FINDING_READERS.toEntries(), ([name, { shows }]) => {
  return {
    name,
    shows,
  };
});

/**
 * Everything the docs site's reference pages are generated from, read from the kit's code: the command line, the
 * configuration's Schema, the protocol's JSON Schemas as `harness-kit protocol schema` prints them, the built-in
 * Policies, the presets and the finding shapes. Nothing in it is written by hand, so the pages cannot drift from the
 * code.
 */
export const referenceModel = Effect.gen(function* () {
  const commands = yield* commandReferences(harnessKitCommand);
  const root = yield* Effect.fromOption(Array.head(commands));
  const configuration = yield* configurationReference;

  return {
    adapters: BuiltInAdapterNameSchema.literals,
    commands,
    configuration,
    findingReaders: findingReadersReference,
    globalFlags: root.globalFlags,
    policies: Array.map(BUILT_IN_CONSTRUCTORS, policyReference),
    presets: presetsReference,
    protocol: protocolSchemas(PROTOCOL_CONTRACTS),
  };
});

/**
 * The reference the docs site's pages are generated from.
 */
export type HarnessKitReference = Effect.Success<typeof referenceModel>;
