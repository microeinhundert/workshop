// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Duration, Effect, Schema, String } from 'effect';

import { FORMATTER_PRESETS, FormatterPresetNameSchema } from '#src/features/format/model/formatter-presets.ts';
import { FILE_PLACEHOLDER } from '#src/features/format/model/formatter.ts';
import { presetDescription, presetToolFields, ToolGlobsSchema, writtenToolFields } from '#src/features/project-tool/model/project-tool.ts';
import { COMMAND_CLEANUP_ALLOWANCE } from '#src/shared/model/command-cleanup.ts';
import { unexpressedCheck } from '#src/shared/model/json-schema-check.ts';

/**
 * A formatter's command as a configuration writes it: the program, then its arguments, one of which holds `{file}`,
 * since a formatter runs on the one edited file and never on the whole repository.
 */
const FormatterCommandSchema = Schema.NonEmptyArray(
  Schema.NonEmptyString.annotate({
    examples: ['npx'],
  }),
).check(
  Schema.makeFilter(
    (words) => {
      return Array.some(words, String.includes(FILE_PLACEHOLDER)) || `has no word with ${FILE_PLACEHOLDER}, the edited file: ${Array.join(words, ' ')}`;
    },
    {
      toJsonSchema: unexpressedCheck,
    },
  ),
);

/**
 * A formatter a configuration writes out:
 *
 * - `glob`: the edited files it takes, one glob or several, relative to the folder the Policy works in.
 * - `whenFile`: a file of that folder without which it is skipped (`.standard.yml`), or several, of which the folder
 *   must hold one.
 * - `run`: the command, a program and its arguments, with `{file}` for the edited file's absolute path. A program
 *   with a `/` is a path relative to the folder (`node_modules/.bin/prettier`), any other is found on `PATH`.
 * - `wrapIf`: a prefix put before the command where a file is in the folder (`{ "file": "Gemfile.lock", "prefix":
 *   ["bundle", "exec"] }`).
 * - `missingHint`: what the note says to do when the program is not installed; `{install}` stands for the project's
 *   install command.
 */
const CustomFormatterSchema = Schema.Struct({
  ...writtenToolFields('formatter'),
  glob: ToolGlobsSchema.annotate({
    description: 'The edited files the formatter takes, one glob or several, relative to the folder the Policy works in.',
  }),
  run: FormatterCommandSchema.annotate({
    description: "The formatter command, a program and its arguments, with `{file}` for the edited file's absolute path; a program with a `/` is a path relative to the folder, any other is found on `PATH`.",
    examples: [['npx', 'prettier', '--write', '{file}']],
  }),
});

/**
 * A formatter the kit knows, named by `preset`, whose `glob` and `whenFile` an entry may replace.
 */
const PresetFormatterSchema = Schema.Struct({
  ...presetToolFields({
    files: 'edited files',
    kind: 'formatter',
    marker: '.prettierrc',
  }),
  preset: FormatterPresetNameSchema.annotate({
    description: presetDescription('formatter', FORMATTER_PRESETS.entries),
  }),
});

/**
 * How long a formatter may run by default before it is stopped.
 */
const DEFAULT_DEADLINE = Duration.seconds(10);

/**
 * The options of `format-on-edit`, as a configuration writes them. Each option's meaning and default are on the option
 * itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the docs
 * site's option tables render.
 */
export const FormatOnEditOptionsSchema = Schema.Struct({
  deadlineMillis: Schema.Int.check(Schema.isGreaterThan(0))
    .annotate({
      description: 'How long the formatter may run, in milliseconds, before it is stopped.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(Duration.toMillis(DEFAULT_DEADLINE)))),
  formatters: Schema.NonEmptyArray(Schema.Union([CustomFormatterSchema, PresetFormatterSchema])).annotate({
    description: 'The formatters in the order they are tried, each a `preset` or a command; the first whose glob takes the edited file and whose `whenFile` the folder holds runs, and no other.',
  }),
  shellWrites: Schema.Boolean.annotate({
    description: 'Whether the files a `Bash` call writes are formatted too: the files it adds or changes that a formatter takes and git does not ignore.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(false))),
  shellWritesLimit: Schema.Int.check(Schema.isGreaterThan(0))
    .annotate({
      description: "The most files formatted after one `Bash` call; past it none is formatted and a note in Claude Code's debug log names the count. Only with `shellWrites`.",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(50))),
});

/**
 * The decoded options of `format-on-edit`.
 */
export type FormatOnEditOptions = typeof FormatOnEditOptionsSchema.Type;

/**
 * How many formatter deadlines the Policy's timeout holds with `shellWrites`, where a call's files are formatted
 * {@link SHELL_WRITES_CONCURRENCY} at a time.
 */
const SHELL_WRITES_DEADLINES = 3;

/**
 * How many files formatted after a `Bash` call run at once.
 */
export const SHELL_WRITES_CONCURRENCY = 4;

/**
 * How many formatter deadlines the Policy's timeout holds for the given options.
 */
const deadlinesHeld = (options: FormatOnEditOptions) => {
  if (!options.shellWrites) {
    return 1;
  }

  return SHELL_WRITES_DEADLINES;
};

/**
 * The Policy's timeout for the given options: the deadline (three with `shellWrites`) and the cleanup after it (an
 * interrupted formatter's grace, its kill and the note), so the Policy, not the dispatcher, says why the formatter did
 * not finish.
 */
export const formatTimeout = (options: FormatOnEditOptions): Duration.Duration => {
  return Duration.sum(Duration.times(Duration.millis(options.deadlineMillis), deadlinesHeld(options)), COMMAND_CLEANUP_ALLOWANCE);
};

/**
 * The Policy's timeout with the default deadline.
 */
export const FORMAT_TIMEOUT: Duration.Duration = Duration.sum(DEFAULT_DEADLINE, COMMAND_CLEANUP_ALLOWANCE);
