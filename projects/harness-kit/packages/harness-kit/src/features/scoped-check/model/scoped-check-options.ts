// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Effect, Schema } from 'effect';

/**
 * Where the commits a stop check judges start from, tried in the order written: `session-start`, the last commit of
 * `HEAD` before the session's first transcript timestamp, or the last one that is on the default branch of `origin`
 * too where that is later; `{ mergeBase: <ref> }`, the fork point of `HEAD` from a branch such as
 * `origin/main` (the ref itself when they share none); `{ ref: <ref> }`, a commit by name.
 */
const DiffBaseSchema = Schema.Union([
  Schema.Literal('session-start'),
  Schema.Struct({
    mergeBase: Schema.String.annotate({
      description: 'A branch whose fork point from `HEAD` is the diff base (the ref itself when they share none).',
      examples: ['origin/main'],
    }),
  }),
  Schema.Struct({
    ref: Schema.String.annotate({
      description: 'A commit, by name, that is the diff base.',
      examples: ['3f2c1a9e5b7d4c6a8e0f1b2c3d4e5f6a7b8c9d0e'],
    }),
  }),
]);

/**
 * One way to find a stop check's diff base.
 */
export type DiffBase = typeof DiffBaseSchema.Type;

/**
 * The option that names the ways to find a stop check's diff base.
 */
export const DiffBasesSchema = DiffBaseSchema.pipe(Schema.Array)
  .annotate({
    description: 'The ways to find the diff base, the first found winning: `session-start` (the commit `HEAD` was on when the session began, or the last one that is on the default branch of `origin` too where that is later), `{ mergeBase }` or `{ ref }`.',
  })
  .pipe(Schema.withDecodingDefaultKey(Effect.succeed<readonly DiffBase[]>(['session-start'])));

/**
 * The option that names the agent types a stop check also holds at their end, beside the main agent: none unless set.
 * Each is a whole name, never empty, since Claude Code's own helper agents may end with an empty type.
 */
export const SubagentTypesSchema = Schema.NonEmptyString.annotate({
  examples: ['builder'],
})
  .pipe(Schema.Array)
  .annotate({
    description:
      "The agent types, each by its whole name, whose subagents the check also holds at their end (`SubagentStop`) for what they changed, beside the main agent at its stops. A held subagent takes its parent's time: whoever waits for it waits for the check and the fix too.",
  })
  .pipe(Schema.withDecodingDefaultKey(Effect.succeed([])));

/**
 * The text standing for the diff base commit in a command.
 */
export const DIFF_BASE_PLACEHOLDER = '{diff_base}';

/**
 * A positive whole number.
 */
const PositiveIntSchema = Schema.Int.check(Schema.isGreaterThan(0));

/**
 * The fields of a stop check's `output` option that limit what of its output is shown.
 */
export const OUTPUT_LIMIT_FIELDS = {
  maxLineChars: PositiveIntSchema.annotate({
    description: 'The most characters of a line shown before it is cut.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(300))),
  maxLines: PositiveIntSchema.annotate({
    description: 'The most lines of output shown.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(120))),
};
