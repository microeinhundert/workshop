// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { ByteSize, Duration, Effect, Option, Predicate, Schema, SchemaGetter, SchemaTransformation } from 'effect';

import { SESSION_START_DEADLINE } from '#src/features/session/model/session-start-deadline.ts';

/**
 * A positive whole number of milliseconds, as a configuration writes a duration.
 */
const MillisSchema = Schema.Int.check(Schema.isGreaterThan(0));

/**
 * A size as a configuration would write it: in the largest binary unit that says it exactly (`10 GiB`), else in bytes.
 */
const writtenSize = (size: ByteSize.ByteSize) => {
  const short = ByteSize.format(size, {
    system: 'binary',
  });

  if (Option.exists(ByteSize.fromString(short), ByteSize.equals(size))) {
    return short;
  }

  return ByteSize.format(size, {
    unit: 'B',
  });
};

/**
 * The free space below which the disk counts as low: a size of at least one byte, as a configuration writes it with
 * its unit (`"10 GiB"`), read as `Schema.ByteSizeFromString` reads it. No schema of Effect encodes a size in a larger
 * unit than the byte: that one writes its exact count (`10737418240 bytes`), and `ByteSizeFromBigInt` and
 * `ByteSizeFromNumber` give the count itself. So this one encodes it with {@link writtenSize}, which the reference
 * shows as the default. The written text carries the description, since the JSON Schema is of the text.
 */
const LowDiskSchema = Schema.NonEmptyString.annotate({
  description: 'The free space below which the disk counts as low, a size with its unit such as `"1.5 GB"`.',
  examples: ['10 GiB'],
}).pipe(
  Schema.decodeTo(Schema.ByteSize, {
    decode: SchemaTransformation.byteSizeFromString.decode,
    encode: SchemaGetter.transform(writtenSize),
  }),
  Schema.check(
    Schema.makeFilter(Predicate.not(ByteSize.isZero), {
      expected: 'a size of at least one byte',
    }),
  ),
);

/**
 * The options of the worktree-health Policy, as a configuration writes them. Each option's
 * meaning and default are on the option itself, its `description` annotation and decoding
 * default, which the reference (`optionsReference`) and the docs site's option tables render.
 */
export const WorktreeHealthOptionsSchema = Schema.Struct({
  deadlineMillis: MillisSchema.annotate({
    description: 'How long the whole check may take, in milliseconds, before it says why it could not finish.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(Duration.toMillis(SESSION_START_DEADLINE)))),
  lowDisk: LowDiskSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed('10 GiB'))),
  measureMillis: MillisSchema.annotate({
    description: "How long measuring the other worktrees' `node_modules` with `du` may take, in milliseconds, before they are listed without sizes.",
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(4000))),
  worktreesFolder: Schema.NonEmptyString.annotate({
    description: 'The folder below the main checkout where worktrees are made, searched beside the worktrees git registers.',
    examples: ['tmp/worktrees'],
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('.claude/worktrees'))),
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
 * The worktree-health options as the Policy uses them.
 */
export interface WorktreeHealthSettings {
  readonly deadline: Duration.Duration;
  readonly lowDisk: ByteSize.ByteSize;
  readonly measureTimeout: Duration.Duration;
  readonly worktreesFolder: string;
}

/**
 * The settings for the given options.
 */
export const worktreeHealthSettings = (options: WorktreeHealthOptions): WorktreeHealthSettings => {
  return {
    deadline: Duration.millis(options.deadlineMillis),
    lowDisk: options.lowDisk,
    measureTimeout: Duration.millis(options.measureMillis),
    worktreesFolder: options.worktreesFolder,
  };
};
