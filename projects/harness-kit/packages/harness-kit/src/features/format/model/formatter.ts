// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Duration, Function, Option, pipe, Predicate, Schema, String, Tuple } from 'effect';

import { COMMAND_CLEANUP_ALLOWANCE } from '#src/features/session/model/session-start-deadline.ts';
import { GlobSchema } from '#src/shared/model/glob-match.ts';
import { unexpressedCheck } from '#src/shared/model/json-schema-check.ts';

/**
 * The placeholder of a formatter's command that stands for the edited file.
 */
export const FILE_PLACEHOLDER = '{file}';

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
 * A prefix put before a formatter's command where a file is in the folder the Policy works in, such as `bundle exec`
 * with a `Gemfile.lock`.
 */
const CommandPrefixSchema = Schema.Struct({
  file: Schema.NonEmptyString.annotate({
    description: 'A file whose presence in the folder the Policy works in puts the prefix before the command.',
    examples: ['Gemfile.lock'],
  }),
  prefix: Schema.NonEmptyArray(
    Schema.NonEmptyString.annotate({
      examples: ['bundle'],
    }),
  ).annotate({
    description: 'The words put before the formatter command, a program and its arguments.',
  }),
});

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
 * The formatters the kit knows by name.
 */
export const FormatterPresetNameSchema = Schema.Literals(['biome', 'gofmt', 'oxfmt', 'prettier', 'rubocop', 'ruff', 'standardrb']);

/**
 * The name of a formatter the kit knows.
 */
export type FormatterPresetName = typeof FormatterPresetNameSchema.Type;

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
 * A formatter entry as the options hold it: written out, or a preset.
 */
type FormatterEntry = FormatOnEditOptions['formatters'][number];

/**
 * A formatter as the Policy tries it, presets expanded and defaults filled in.
 */
export interface Formatter {
  readonly globs: readonly string[];
  readonly missingHint: Option.Option<string>;
  readonly run: readonly [string, ...string[]];
  readonly whenFile: Option.Option<string>;
  readonly wrapIf: Option.Option<typeof CommandPrefixSchema.Type>;
}

/**
 * The Ruby files Standard and RuboCop take.
 */
const RUBY_GLOBS = ['**/*.rb', '**/*.rake', '**/*.gemspec', '**/Gemfile', '**/Rakefile', '**/config.ru'];

/**
 * Bundler's prefix, which runs a Ruby formatter at the version the lockfile pins.
 */
const BUNDLE_EXEC = Option.some({
  file: 'Gemfile.lock',
  prefix: Tuple.make('bundle', 'exec'),
});

/**
 * The placeholder of a missing-program hint that stands for the project's install command (`npm ci`, `pnpm install
 * --frozen-lockfile`, …), as its package manager names it.
 */
export const INSTALL_PLACEHOLDER = '{install}';

/**
 * What the note says when a formatter installed with the project's Node packages is missing.
 */
const NODE_PACKAGE_HINT = Option.some(`run ${INSTALL_PLACEHOLDER}; a fresh worktree has no node_modules`);

/**
 * What the note says when a Ruby formatter is missing and no lockfile pins it.
 */
const rubyHint = (gem: string) => {
  return Option.some(`add ${gem} to the Gemfile and run \`bundle install\`, or \`gem install ${gem}\``);
};

/**
 * The formatters the kit knows, by name. The program of each Node formatter is the project's own, found in its
 * package manager's module folders, and its hint names that manager's install command.
 */
const PRESETS = LookupTable.make<FormatterPresetName, Formatter>({
  biome: {
    globs: ['**/*'],
    missingHint: NODE_PACKAGE_HINT,
    run: ['node_modules/.bin/biome', 'format', '--write', '--files-ignore-unknown=true', '--no-errors-on-unmatched', FILE_PLACEHOLDER],
    whenFile: Option.some('biome.json'),
    wrapIf: Option.none(),
  },
  gofmt: {
    globs: ['**/*.go'],
    missingHint: Option.some('install Go, which brings gofmt'),
    run: ['gofmt', '-w', FILE_PLACEHOLDER],
    whenFile: Option.none(),
    wrapIf: Option.none(),
  },
  oxfmt: {
    globs: ['**/*'],
    missingHint: NODE_PACKAGE_HINT,
    run: ['node_modules/.bin/oxfmt', '--write', '--no-error-on-unmatched-pattern', FILE_PLACEHOLDER],
    whenFile: Option.none(),
    wrapIf: Option.none(),
  },
  prettier: {
    globs: ['**/*'],
    missingHint: NODE_PACKAGE_HINT,
    run: ['node_modules/.bin/prettier', '--write', '--ignore-unknown', '--log-level', 'warn', FILE_PLACEHOLDER],
    whenFile: Option.none(),
    wrapIf: Option.none(),
  },
  rubocop: {
    globs: RUBY_GLOBS,
    missingHint: rubyHint('rubocop'),
    run: ['rubocop', '--autocorrect', FILE_PLACEHOLDER],
    whenFile: Option.some('.rubocop.yml'),
    wrapIf: BUNDLE_EXEC,
  },
  ruff: {
    globs: ['**/*.py', '**/*.pyi'],
    missingHint: Option.some('install Ruff, such as with `uv tool install ruff` or `pipx install ruff`'),
    run: ['ruff', 'format', FILE_PLACEHOLDER],
    whenFile: Option.none(),
    wrapIf: Option.none(),
  },
  standardrb: {
    globs: RUBY_GLOBS,
    missingHint: rubyHint('standard'),
    run: ['standardrb', '--fix', FILE_PLACEHOLDER],
    whenFile: Option.some('.standard.yml'),
    wrapIf: BUNDLE_EXEC,
  },
});

/**
 * One glob or several as a list.
 */
const globList = (glob: typeof FormatterGlobsSchema.Type): readonly string[] => {
  return Array.ensure<string>(glob);
};

/**
 * A formatter entry as the Policy tries it: a preset with the entry's `glob` and `whenFile` in place of its own, or the
 * formatter the entry writes out.
 */
export const formatterOf = (entry: FormatterEntry): Formatter => {
  if (Predicate.hasProperty(entry, 'preset')) {
    const preset = PRESETS.get(entry.preset);

    return {
      ...preset,
      globs: pipe(Option.fromUndefinedOr(entry.glob), Option.map(globList), Option.getOrElse(Function.constant(preset.globs))),
      whenFile: Option.orElse(Option.fromUndefinedOr(entry.whenFile), Function.constant(preset.whenFile)),
    };
  }

  return {
    globs: globList(entry.glob),
    missingHint: Option.fromUndefinedOr(entry.missingHint),
    run: entry.run,
    whenFile: Option.fromUndefinedOr(entry.whenFile),
    wrapIf: Option.fromUndefinedOr(entry.wrapIf),
  };
};

/**
 * The command that formats the given file: the formatter's own with `{file}` replaced, behind its prefix when the
 * folder holds the prefix's file.
 */
export const formatCommand = (formatter: Formatter, file: string, prefixed: boolean): readonly [string, ...string[]] => {
  const command = Array.map(formatter.run, String.replaceAll(FILE_PLACEHOLDER, file));

  return Option.match(Option.filter(formatter.wrapIf, Function.constant(prefixed)), {
    onNone: Function.constant(command),
    onSome: ({ prefix }) => {
      return Array.appendAll(prefix, command);
    },
  });
};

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

/**
 * Whether a program is a path (it holds a `/`), relative to the folder the Policy works in, rather than a name found on
 * `PATH`.
 */
export const isProgramPath: Predicate.Predicate<string> = String.includes('/');
