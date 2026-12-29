import { Console, Effect, Match, Schema } from 'effect';
import { Argument, Command, Flag } from 'effect/cli';

import { platformFlag } from '#src/app/cli/platform-flag.ts';
import { PLATFORMS } from '#src/app/platforms.ts';
import { validatePlugins } from '#src/features/plugin/lib/plugin-validation.ts';
import { requireCatalog, type Target, TargetSchema } from '#src/features/plugin/model/check-options.ts';
import { areAllValid, type CheckedPlugin, invalidMessage, jsonOutput, JsonOutputSchema, textOutput } from '#src/features/plugin/model/plugin-report.ts';
import { validationFailed } from '#src/shared/model/validation-failures.ts';

/**
 * How the command prints its findings: lines of text, or one JSON document.
 */
const FormatSchema = Schema.Literals(['text', 'json']);

/**
 * How the command prints its findings.
 */
type Format = typeof FormatSchema.Type;

/**
 * What the command prints its findings for: the checked plugins, how they were judged and in which format.
 */
interface Printing {
  readonly format: Format;
  readonly plugins: readonly CheckedPlugin[];
  readonly strict: boolean;
  readonly target: Target;
}

/**
 * Encodes the JSON output as JSON text.
 */
const encodeJsonOutput = Schema.encodeEffect(Schema.fromJsonString(JsonOutputSchema));

/**
 * Prints lines in order to one of the command's streams.
 */
const printLines = (lines: readonly string[], print: (line: string) => Effect.Effect<void>) => {
  return Effect.forEach(
    lines,
    (line) => {
      return print(line);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * Prints each diagnostic on standard error and each plugin's summary on standard output.
 */
const printText = Effect.fnUntraced(function* (printing: Printing) {
  const output = textOutput(printing.plugins, printing.strict);

  yield* printLines(output.stderr, (line) => {
    return Console.error(line);
  });

  yield* printLines(output.stdout, (line) => {
    return Console.log(line);
  });
});

/**
 * Prints one JSON document with every plugin's report on standard output.
 */
const printJson = Effect.fnUntraced(function* (printing: Printing) {
  const text = yield* encodeJsonOutput(jsonOutput(printing.plugins, printing));

  yield* Console.log(text);
});

/**
 * Prints the findings in the format asked for.
 */
const printFindings = (printing: Printing) => {
  return Match.value(printing.format).pipe(
    Match.when('json', () => {
      return printJson(printing);
    }),
    Match.when('text', () => {
      return printText(printing);
    }),
    Match.exhaustive,
  );
};

/**
 * Checks plugin folders without changing their files or reaching a connected
 * service, prints what it found, and fails when a plugin does not pass.
 */
export const validatePluginCommand = Command.make(
  'validate',
  {
    catalogSkill: Flag.String('catalog-skill').pipe(Flag.withDescription('Skill that must defer to the catalog tool instead of listing its stages'), Flag.optional),
    catalogTool: Flag.String('catalog-tool').pipe(Flag.withDescription('Tool the catalog skill defers to; given with --catalog-skill'), Flag.optional),
    folders: Argument.Directory('plugin', {
      mustExist: true,
    }).pipe(Argument.withDescription('Plugin folders to check'), Argument.atLeast(1)),
    format: Flag.Literals('format', FormatSchema.literals).pipe(Flag.withDescription('Print findings as lines of text or as one JSON document'), Flag.withDefault('text')),
    platform: platformFlag,
    strict: Flag.Boolean('strict').pipe(Flag.withDefault(false), Flag.withDescription('Fail a plugin on warnings as well as errors')),
    target: Flag.Literals('target', TargetSchema.literals).pipe(Flag.withDescription('Check a local package, or a submission to the public directory with its listing and review rules'), Flag.withDefault('package')),
  },
  Effect.fnUntraced(function* (input) {
    const catalog = yield* Effect.fromResult(requireCatalog(input.catalogSkill, input.catalogTool));

    const plugins = yield* validatePlugins(input.folders, {
      catalog,
      platform: input.platform,
      platforms: PLATFORMS,
      target: input.target,
    });

    yield* printFindings({
      format: input.format,
      plugins,
      strict: input.strict,
      target: input.target,
    });

    if (!areAllValid(plugins, input.strict)) {
      return yield* validationFailed(invalidMessage(plugins, input.strict));
    }

    return yield* Effect.void;
  }),
).pipe(Command.withDescription('Check ChatGPT and Claude Code plugin folders: manifests, skills, commands, agents, hooks, MCP and LSP servers, apps, listing assets and archive limits'));
