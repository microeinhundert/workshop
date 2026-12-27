// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { ByteSize, Duration, Function, Option, pipe, Predicate, Schema, SchemaTransformation } from 'effect';

import { sessionStartDeadline } from '#src/features/session/model/session-start-deadline.ts';

/**
 * A positive whole number of milliseconds, as a configuration writes a duration.
 */
const MillisSchema = Schema.Int.check(Schema.isGreaterThan(0));

/**
 * The free space below which the disk counts as low: a size of at least one byte, as a configuration writes it with
 * its unit (`"10 GiB"`), read as `Schema.ByteSizeFromString` reads it. The written text carries the description, since
 * the JSON Schema is of the text.
 */
const LowDiskSchema = Schema.NonEmptyString.annotate({
  description: 'The free space below which the disk counts as low, a size with its unit such as `"1.5 GB"`; `"10 GiB"` when absent.',
  examples: ['10 GiB'],
}).pipe(
  Schema.decodeTo(Schema.ByteSize, SchemaTransformation.byteSizeFromString),
  Schema.check(
    Schema.makeFilter(Predicate.not(ByteSize.isZero), {
      expected: 'a size of at least one byte',
    }),
  ),
);

/**
 * The options of the worktree-health Policy, as a configuration writes them. Each option's meaning and default are on
 * the option itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and
 * the docs site's option tables render.
 */
export const WorktreeHealthOptionsSchema = Schema.Struct({
  deadlineMillis: Schema.optionalKey(
    MillisSchema.annotate({
      description: 'How long the whole check may take, in milliseconds, before it says why it could not finish (6000 when absent).',
    }),
  ),
  lowDisk: Schema.optionalKey(LowDiskSchema),
  measureMillis: Schema.optionalKey(
    MillisSchema.annotate({
      description: "How long measuring the other worktrees' `node_modules` with `du` may take, in milliseconds, before they are listed without sizes (4000 when absent).",
    }),
  ),
  worktreesFolder: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: 'The folder below the main checkout where worktrees are made, searched beside the worktrees git registers; `.claude/worktrees` when absent.',
      examples: ['tmp/worktrees'],
    }),
  ),
});

/**
 * The options of the worktree-health Policy.
 */
export type WorktreeHealthOptions = typeof WorktreeHealthOptionsSchema.Type;

/**
 * The options of the worktree-health Policy as a configuration writes them, the low-disk limit as text.
 */
export type WrittenWorktreeHealthOptions = typeof WorktreeHealthOptionsSchema.Encoded;

/**
 * The worktree-health options with their defaults filled in.
 */
export interface WorktreeHealthSettings {
  readonly deadline: Duration.Duration;
  readonly lowDisk: ByteSize.ByteSize;
  readonly measureTimeout: Duration.Duration;
  readonly worktreesFolder: string;
}

/**
 * The free space below which the disk counts as low when the options name none.
 */
const DEFAULT_LOW_DISK = ByteSize.gibibytes(10);

/**
 * How long measuring the installs may take when the options name no time.
 */
const DEFAULT_MEASURE_TIMEOUT = Duration.millis(4000);

/**
 * Where worktrees are made when the options name no folder: Claude Code's folder for agents' worktrees.
 */
const DEFAULT_WORKTREES_FOLDER = '.claude/worktrees';

/**
 * The settings for the given options, defaults filled in.
 */
export const worktreeHealthSettings = (options: WorktreeHealthOptions): WorktreeHealthSettings => {
  return {
    deadline: sessionStartDeadline(Option.fromUndefinedOr(options.deadlineMillis)),
    lowDisk: options.lowDisk ?? DEFAULT_LOW_DISK,
    measureTimeout: pipe(
      Option.fromUndefinedOr(options.measureMillis),
      Option.match({
        onNone: Function.constant(DEFAULT_MEASURE_TIMEOUT),
        onSome: Duration.millis,
      }),
    ),
    worktreesFolder: options.worktreesFolder ?? DEFAULT_WORKTREES_FOLDER,
  };
};
