// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Schema } from 'effect';

import type { OutputLimits } from '#src/features/scoped-check/model/output-limit.ts';

/**
 * Where the commits a stop check judges start from, tried in the order written: `session-start`, the last commit of
 * `HEAD` before the session's first transcript timestamp; `{ mergeBase: <ref> }`, the fork point of `HEAD` from a
 * branch such as `origin/main` (the ref itself when they share none); `{ ref: <ref> }`, a commit by name.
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
export const DiffBasesSchema = DiffBaseSchema.pipe(Schema.Array).annotate({
  description: "The ways to find the diff base, the first found winning: `session-start` (the commit `HEAD` was on when the session began), `{ mergeBase }` or `{ ref }`; `['session-start']` when absent.",
});

/**
 * The diff bases tried when the options name none.
 */
export const DEFAULT_DIFF_BASES: readonly DiffBase[] = ['session-start'];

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
  maxLineChars: Schema.optionalKey(
    PositiveIntSchema.annotate({
      description: 'The most characters of a line shown before it is cut; 300 when absent.',
    }),
  ),
  maxLines: Schema.optionalKey(
    PositiveIntSchema.annotate({
      description: 'The most lines of output shown; 120 when absent.',
    }),
  ),
};

/**
 * The output limits an `output` option gives, with the defaults for what it leaves out.
 */
export const outputLimits = (output: Partial<OutputLimits> = {}): OutputLimits => {
  return {
    maxLineChars: output.maxLineChars ?? 300,
    maxLines: output.maxLines ?? 120,
  };
};
