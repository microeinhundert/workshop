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
  diffBase: DiffBaseSchema.pipe(Schema.Array, Schema.optionalKey),
  envSetup: Schema.optionalKey(Schema.String),
  fallbackRun: Schema.optionalKey(Schema.NonEmptyString),
  output: Schema.optionalKey(
    Schema.Struct({
      dedupe: Schema.optionalKey(Schema.Literals(['none', 'tsc'])),
      maxLineChars: Schema.optionalKey(PositiveIntSchema),
      maxLines: Schema.optionalKey(PositiveIntSchema),
    }),
  ),
  require: Schema.optionalKey(
    Schema.Struct({
      file: Schema.NonEmptyString,
      hint: Schema.NonEmptyString,
    }),
  ),
  retryOnExit: Schema.Int.pipe(Schema.Array, Schema.optionalKey),
  run: Schema.NonEmptyString,
  whenChanged: Schema.String.pipe(Schema.Array, Schema.optionalKey),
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
