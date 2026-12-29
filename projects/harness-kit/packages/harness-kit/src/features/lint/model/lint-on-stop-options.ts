// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Effect, Schema, String } from 'effect';

import { FINDING_READERS_TEXT, FindingReaderNameSchema } from '#src/features/lint/model/finding-readers.ts';
import { LINTER_PRESETS, LinterPresetNameSchema } from '#src/features/lint/model/linter-presets.ts';
import { FILES_PLACEHOLDER } from '#src/features/lint/model/linter.ts';
import { presetDescription, presetToolFields, ToolGlobsSchema, writtenToolFields } from '#src/features/project-tool/model/project-tool.ts';
import { DiffBasesSchema, OUTPUT_LIMIT_FIELDS, SubagentTypesSchema } from '#src/features/scoped-check/model/scoped-check-options.ts';
import { StopWhenSchema } from '#src/features/session/model/stop-when.ts';
import { unexpressedCheck } from '#src/shared/model/json-schema-check.ts';

/**
 * Whether a word of a command holds `{files}` where it is not filled: as the program, or beside other text.
 */
const misplacesFiles = (word: string, index: number) => {
  if (word === FILES_PLACEHOLDER) {
    return index === 0;
  }

  return String.includes(word, FILES_PLACEHOLDER);
};

/**
 * A linter's command as a configuration writes it: the program, then its arguments, one of which may be `{files}`.
 */
const LinterCommandSchema = Schema.NonEmptyArray(
  Schema.NonEmptyString.annotate({
    examples: ['npx'],
  }),
).check(
  Schema.makeFilter(
    (words) => {
      return !Array.some(words, misplacesFiles) || `has ${FILES_PLACEHOLDER} as its program or inside a word, where only an argument of its own stands for the changed files: ${Array.join(words, ' ')}`;
    },
    {
      toJsonSchema: unexpressedCheck,
    },
  ),
);

/**
 * An exit code a program fails with: 0 is a pass, and a system keeps no more than a byte of it.
 */
const FailingExitCodeSchema = Schema.Int.check(
  Schema.isBetween({
    maximum: 255,
    minimum: 1,
  }),
).annotate({
  examples: [1],
});

/**
 * The exit codes a linter ends with when it found something, one or several.
 */
const ExitCodesSchema = Schema.Union([FailingExitCodeSchema, Schema.NonEmptyArray(FailingExitCodeSchema)]);

/**
 * A linter a configuration writes out:
 *
 * - `glob`: the changed files it takes, one glob or several, relative to the folder the Policy works in.
 * - `whenFile`: a file of that folder without which it is skipped (`.golangci.yml`), or several, of which the folder
 *   must hold one.
 * - `run`: the command, a program and its arguments. The argument `{files}` stands for the changed files it takes, each
 *   an argument of its own, and `{diff_base}` in any argument for the diff base commit; a command without `{files}`
 *   runs once. A program with a `/` is a path relative to the folder (`node_modules/.bin/eslint`), any other is found
 *   on `PATH`.
 * - `wrapIf`: a prefix put before the command where a file is in the folder (`{ "file": "Gemfile.lock", "prefix":
 *   ["bundle", "exec"] }`).
 * - `missingHint`: what to do when the program is not installed; `{install}` stands for the project's install command.
 * - `findings`: the shape its findings have (`FINDING_READERS`), by which one it prints several times is shown once.
 * - `findingsExitCode`: the exit codes it ends with when it found something, one or several. Any other but 0 is then
 *   answered as a linter that could not run and not as findings to fix.
 * - `rerunOn`: the files that can change its result though it does not take them, one glob or several: a linter that
 *   passed runs again once one of them changed. One that a glob names outright counts though git ignores it.
 */
const CustomLinterSchema = Schema.Struct({
  ...writtenToolFields('linter'),
  findings: Schema.optionalKey(
    FindingReaderNameSchema.annotate({
      description: `How the linter prints its findings, so that one it prints several times is shown once: ${FINDING_READERS_TEXT}. Without it every line is shown.`,
    }),
  ),
  findingsExitCode: Schema.optionalKey(
    ExitCodesSchema.annotate({
      description:
        'The exit codes the linter ends with when it found something, one or several. Any other code but 0 then says that it could not run (a wrong option, a broken configuration), and the agent is told to make it run instead of fixing the files. Without it every code but 0 counts as findings.',
    }),
  ),
  glob: ToolGlobsSchema.annotate({
    description: 'The changed files the linter takes, one glob or several, relative to the folder the Policy works in. A linter that passed runs again once one of them changed.',
  }),
  rerunOn: Schema.optionalKey(
    ToolGlobsSchema.annotate({
      description:
        'Other files that can change what the linter finds, such as its configuration or a header, one glob or several, relative to the folder the Policy works in: a linter that passed runs again once one of them changed, on the files its `glob` takes. A file git ignores counts only where the glob names it without a wildcard or braces (`build/compile_commands.json`), or behind `**/` alone, which looks in the folders of the files the linter takes and those above.',
    }),
  ),
  run: LinterCommandSchema.annotate({
    description:
      'The linter command, a program and its arguments, run without a shell; the argument `{files}` stands for the changed files it takes, each relative to the folder, and `{diff_base}` in any argument for the diff base commit. Without `{files}` it runs once for the folder. A program with a `/` is a path relative to the folder, any other is found on `PATH`.',
    examples: [['npx', 'eslint', '{files}']],
  }),
});

/**
 * A linter the kit knows, named by `preset`, whose `glob` and `whenFile` an entry may replace.
 */
const PresetLinterSchema = Schema.Struct({
  ...presetToolFields({
    files: 'changed files',
    kind: 'linter',
    marker: 'compile_commands.json',
  }),
  preset: LinterPresetNameSchema.annotate({
    description: presetDescription('linter', LINTER_PRESETS.entries),
  }),
});

/**
 * The options of `lint-on-stop`, as a configuration writes them. Each option's meaning and default are on the option
 * itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the docs
 * site's option tables render.
 */
export const LintOnStopOptionsSchema = Schema.Struct({
  diffBase: DiffBasesSchema,
  linters: Schema.NonEmptyArray(Schema.Union([CustomLinterSchema, PresetLinterSchema])).annotate({
    description:
      'The linters in the order they run, each a `preset` or a command, on the changed files its glob takes (committed since the diff base, uncommitted or untracked); one that takes none, or whose `whenFile` the folder does not hold, does not run. All of them run, whichever fail.',
  }),
  output: Schema.Struct(OUTPUT_LIMIT_FIELDS)
    .annotate({
      description: "How each linter's output is shortened for the agent: at most `maxLines` lines of `maxLineChars` characters each.",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  subagentTypes: SubagentTypesSchema,
  when: StopWhenSchema.annotate({
    description: 'When the linters run: `touched`, when the session holds a Touch; `changed`, also when `git status` shows a changed file that a linter takes; `always`, at every stop (the changes since the diff base still decide which linters run).',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed<'touched'>('touched'))),
});

/**
 * The decoded options of `lint-on-stop`.
 */
export type LintOnStopOptions = typeof LintOnStopOptionsSchema.Type;
