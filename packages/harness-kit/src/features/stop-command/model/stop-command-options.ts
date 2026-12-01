import { Schema } from 'effect';

import type { OutputBounds } from '#src/features/stop-command/model/output-bound.ts';

/**
 * Where the commits a stop check judges start from, tried in the order written: `session-start`, the last commit of
 * `HEAD` before the session's first transcript timestamp; `{ mergeBase: <ref> }`, the fork point of `HEAD` from a
 * branch such as `origin/main` (the ref itself when they share none); `{ ref: <ref> }`, a commit by name.
 */
const DiffBaseSchema = Schema.Union([
  Schema.Literal('session-start'),
  Schema.Struct({
    mergeBase: Schema.String,
  }),
  Schema.Struct({
    ref: Schema.String,
  }),
]);

/**
 * One way to find a stop check's diff base.
 */
export type DiffBase = typeof DiffBaseSchema.Type;

/**
 * A positive whole number.
 */
const PositiveIntSchema = Schema.Int.check(Schema.isGreaterThan(0));

/**
 * The options of a stop command (P11), as a configuration writes them:
 *
 * - `run`: the command, run by `bash` in the folder the Policy works in; `{diff_base}` stands for the diff base commit.
 * - `whenChanged`: globs, relative to that folder, of the changed files that make it run (any change when absent).
 *   Changed means committed since the diff base, plus uncommitted, plus untracked.
 * - `diffBase`: the ways to find the diff base, first found wins (default `['session-start']`); with none found it runs
 *   `fallbackRun` on the whole tree when given, else judges the changes since `HEAD`.
 * - `require`: a `file` the command needs, relative to the folder; while it is missing the stop blocks with `hint`.
 * - `envSetup`: shell text run before the command in the same shell, such as `source "$NVM_DIR/nvm.sh" && nvm use`.
 * - `retryOnExit`: exit codes after which the command runs once more, such as 130 and 143 for an interruption.
 * - `output`: how its output is shortened for the agent (`maxLines` 120, `maxLineChars` 300, `dedupe` `none`).
 */
export const StopCommandOptionsSchema = Schema.Struct({
  diffBase: DiffBaseSchema.pipe(Schema.Array)
    .annotate({
      description: "The ways to find the diff base, the first found winning: `session-start` (the commit `HEAD` was on when the session began), `{ mergeBase }` or `{ ref }`; `['session-start']` when absent.",
    })
    .pipe(Schema.optionalKey),
  envSetup: Schema.optionalKey(
    Schema.String.annotate({
      description: 'Shell text run before the command in the same shell, such as `source "$NVM_DIR/nvm.sh" && nvm use`.',
    }),
  ),
  fallbackRun: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: 'The command to run on the whole tree when no diff base is found; without it the changes since `HEAD` are judged.',
    }),
  ),
  output: Schema.optionalKey(
    Schema.Struct({
      dedupe: Schema.optionalKey(Schema.Literals(['none', 'tsc'])),
      maxLineChars: Schema.optionalKey(PositiveIntSchema),
      maxLines: Schema.optionalKey(PositiveIntSchema),
    }).annotate({
      description: 'How the output is shortened for the agent: `maxLines` (120), `maxLineChars` (300) and `dedupe` (`none`, or `tsc` to show each TypeScript error once).',
    }),
  ),
  require: Schema.optionalKey(
    Schema.Struct({
      file: Schema.NonEmptyString,
      hint: Schema.NonEmptyString,
    }).annotate({
      description: 'A `file` the command needs, relative to the folder; while it is missing the stop blocks with `hint`.',
    }),
  ),
  retryOnExit: Schema.Int.pipe(Schema.Array)
    .annotate({
      description: 'Exit codes after which the command runs once more, such as 130 and 143 for an interruption.',
    })
    .pipe(Schema.optionalKey),
  run: Schema.NonEmptyString.annotate({
    description: 'The command, run by `bash` in the folder the Policy works in; `{diff_base}` stands for the diff base commit.',
  }),
  whenChanged: Schema.String.pipe(Schema.Array)
    .annotate({
      description: 'Globs, relative to that folder, of the changed files (committed since the diff base, uncommitted or untracked) that make it run; any change when absent.',
    })
    .pipe(Schema.optionalKey),
});

/**
 * The options of a stop command.
 */
export type StopCommandOptions = typeof StopCommandOptionsSchema.Type;

/**
 * The diff bases tried when the options name none.
 */
export const DEFAULT_DIFF_BASES: readonly DiffBase[] = ['session-start'];

/**
 * The output bounds of the options, with the defaults for what they leave out.
 */
export const outputBounds = (options: StopCommandOptions): OutputBounds => {
  return {
    dedupe: options.output?.dedupe ?? 'none',
    maxLineChars: options.output?.maxLineChars ?? 300,
    maxLines: options.output?.maxLines ?? 120,
  };
};

/**
 * The text standing for the diff base commit in a command.
 */
export const DIFF_BASE_PLACEHOLDER = '{diff_base}';
