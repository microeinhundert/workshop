// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Duration, Function, Option, Schema, String } from 'effect';

import { FormatterPresetNameSchema } from '#src/features/format/model/formatter-presets.ts';
import { CommandPrefixSchema, FILE_PLACEHOLDER } from '#src/features/format/model/formatter.ts';
import { COMMAND_CLEANUP_ALLOWANCE } from '#src/features/session/model/session-start-deadline.ts';
import { GlobSchema } from '#src/shared/model/glob-match.ts';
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
 * The files a formatter takes: one glob or several, relative to the folder the Policy works in.
 */
const FormatterGlobsSchema = Schema.Union([
  GlobSchema.annotate({
    examples: ['src/**/*.ts'],
  }),
  Schema.NonEmptyArray(
    GlobSchema.annotate({
      examples: ['src/**/*.ts'],
    }),
  ),
]);

/**
 * A formatter a configuration writes out:
 *
 * - `glob`: the edited files it takes, one glob or several, relative to the folder the Policy works in.
 * - `whenFile`: a file of that folder without which it is skipped (`.standard.yml`).
 * - `run`: the command, a program and its arguments, with `{file}` for the edited file's absolute path. A program
 *   with a `/` is a path relative to the folder (`node_modules/.bin/prettier`), any other is found on `PATH`.
 * - `wrapIf`: a prefix put before the command where a file is in the folder (`{ "file": "Gemfile.lock", "prefix":
 *   ["bundle", "exec"] }`).
 * - `missingHint`: what the note says to do when the program is not installed; `{install}` stands for the project's
 *   install command.
 */
const CustomFormatterSchema = Schema.Struct({
  glob: FormatterGlobsSchema.annotate({
    description: 'The edited files the formatter takes, one glob or several, relative to the folder the Policy works in.',
  }),
  missingHint: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "What the note says to do when the formatter's program is not installed; `{install}` stands for the project's install command.",
      examples: ['run {install}; a fresh worktree has no node_modules'],
    }),
  ),
  run: FormatterCommandSchema.annotate({
    description: "The formatter command, a program and its arguments, with `{file}` for the edited file's absolute path; a program with a `/` is a path relative to the folder, any other is found on `PATH`.",
    examples: [['npx', 'prettier', '--write', '{file}']],
  }),
  whenFile: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: 'A file of the folder the Policy works in, without which the formatter is skipped.',
      examples: ['.prettierrc'],
    }),
  ),
  wrapIf: Schema.optionalKey(
    CommandPrefixSchema.annotate({
      description: 'A prefix put before the command where a file is in the folder, such as `bundle exec` with a `Gemfile.lock`.',
    }),
  ),
});

/**
 * A formatter the kit knows, named by `preset`, whose `glob` and `whenFile` an entry may replace.
 */
const PresetFormatterSchema = Schema.Struct({
  glob: Schema.optionalKey(
    FormatterGlobsSchema.annotate({
      description: "The edited files the formatter takes, replacing the preset's own; one glob or several, relative to the folder the Policy works in.",
    }),
  ),
  preset: FormatterPresetNameSchema.annotate({
    description: 'The formatter the kit knows by this name: `biome`, `gofmt`, `oxfmt`, `prettier`, `rubocop`, `ruff` or `standardrb`.',
  }),
  whenFile: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "A file of the folder the Policy works in, without which the formatter is skipped, replacing the preset's own.",
      examples: ['.prettierrc'],
    }),
  ),
});

/**
 * The options of `format-on-edit`, as a configuration writes them. Each option's meaning and default are on the option
 * itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the docs
 * site's option tables render.
 */
export const FormatOnEditOptionsSchema = Schema.Struct({
  deadlineMillis: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThan(0)).annotate({
      description: 'How long the formatter may run, in milliseconds, before it is stopped (10000 when absent).',
    }),
  ),
  formatters: Schema.NonEmptyArray(Schema.Union([CustomFormatterSchema, PresetFormatterSchema])).annotate({
    description: 'The formatters in the order they are tried, each a `preset` or a command; the first whose glob takes the edited file and whose `whenFile` the folder holds runs, and no other.',
  }),
  shellWrites: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: 'Whether the files a `Bash` call writes are formatted too: the files it adds or changes that a formatter takes and git does not ignore (false when absent).',
    }),
  ),
  shellWritesLimit: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThan(0)).annotate({
      description: 'The most files formatted after one `Bash` call; past it none is formatted and a note names the count (50 when absent). Only with `shellWrites`.',
    }),
  ),
});

/**
 * The decoded options of `format-on-edit`.
 */
export type FormatOnEditOptions = typeof FormatOnEditOptionsSchema.Type;

/**
 * How long a formatter may run by default before it is stopped.
 */
const DEFAULT_DEADLINE = Duration.seconds(10);

/**
 * The deadline of the formatter for the given options.
 */
export const formatDeadline = (options: FormatOnEditOptions): Duration.Duration => {
  return Option.match(Option.fromUndefinedOr(options.deadlineMillis), {
    onNone: Function.constant(DEFAULT_DEADLINE),
    onSome: Duration.millis,
  });
};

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
 * The most files formatted after one `Bash` call when the options give no limit.
 */
const DEFAULT_SHELL_WRITES_LIMIT = 50;

/**
 * The most files formatted after one `Bash` call under the given options.
 */
export const shellWritesLimit = (options: FormatOnEditOptions): number => {
  return options.shellWritesLimit ?? DEFAULT_SHELL_WRITES_LIMIT;
};

/**
 * How many formatter deadlines the Policy's timeout holds for the given options.
 */
const deadlinesHeld = (options: FormatOnEditOptions) => {
  if (options.shellWrites !== true) {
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
  return Duration.sum(Duration.times(formatDeadline(options), deadlinesHeld(options)), COMMAND_CLEANUP_ALLOWANCE);
};

/**
 * The Policy's timeout with the default deadline.
 */
export const FORMAT_TIMEOUT: Duration.Duration = Duration.sum(DEFAULT_DEADLINE, COMMAND_CLEANUP_ALLOWANCE);
