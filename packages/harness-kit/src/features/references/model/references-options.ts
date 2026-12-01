import { Schema } from 'effect';

/**
 * A kind of reference a reply may hold: a tracker key (`T-12`), a number (`#32`), a number of another repository
 * (`team/app#12`) or a pull request named in words (`PR 12`, `pull request 12`).
 */
export const ReferenceKindSchema = Schema.Literals(['hash_number', 'owner_repo_number', 'pr_word_number', 'tracker_key']);

/**
 * A kind of reference a reply may hold.
 */
export type ReferenceKind = typeof ReferenceKindSchema.Type;

/**
 * The options of the references check (P14), as a configuration writes them:
 *
 * - `kinds`: the kinds of reference it looks for (default all four).
 * - `keyPrefixes`: the project prefixes of tracker keys; without it, the tracker projects of the repository's project
 *   (`tracker.projects`), and without either no tracker key is looked for.
 * - `ruleDoc`: a document the refusal names for how references are written.
 */
export const ReferencesOptionsSchema = Schema.Struct({
  keyPrefixes: Schema.NonEmptyString.pipe(Schema.Array)
    .annotate({
      description: "The project prefixes of tracker keys; without it, the tracker projects of the repository's project, and without either no tracker key is looked for.",
    })
    .pipe(Schema.optionalKey),
  kinds: ReferenceKindSchema.pipe(Schema.Array)
    .annotate({
      description: 'The kinds of reference it looks for; all four when absent.',
    })
    .pipe(Schema.optionalKey),
  ruleDoc: Schema.NonEmptyString.annotate({
    description: 'A document the refusal names for how references are written.',
  }).pipe(Schema.optionalKey),
});

/**
 * The options of the references check.
 */
export type ReferencesOptions = typeof ReferencesOptionsSchema.Type;
