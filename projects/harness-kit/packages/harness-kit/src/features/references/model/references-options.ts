// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Effect, Schema } from 'effect';

import { StopWhenSchema } from '#src/features/session/model/stop-when.ts';

/**
 * A kind of reference a reply may hold: a tracker key (`T-12`), a number (`#32`), a number of another repository
 * (`team/app#12`) or a pull request named in words (`PR 12`, `pull request 12`).
 */
const ReferenceKindSchema = Schema.Literals(['hash_number', 'owner_repo_number', 'pr_word_number', 'tracker_key']);

/**
 * A kind of reference a reply may hold.
 */
export type ReferenceKind = typeof ReferenceKindSchema.Type;

/**
 * The options of the references check (P14), as a configuration writes them. Each option's meaning and default are on
 * the option itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and
 * the docs site's option tables render.
 */
export const ReferencesOptionsSchema = Schema.Struct({
  keyPrefixes: Schema.NonEmptyString.annotate({
    examples: ['SHOP'],
  })
    .pipe(Schema.Array)
    .annotate({
      description: "The project prefixes of tracker keys; without it, the tracker projects of the repository's project, and without either no tracker key is looked for.",
    })
    .pipe(Schema.optionalKey),
  kinds: ReferenceKindSchema.pipe(Schema.Array)
    .annotate({
      description: 'The kinds of reference it looks for.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(ReferenceKindSchema.literals))),
  ruleDoc: Schema.NonEmptyString.annotate({
    description: 'A document the refusal names for how references are written.',
    examples: ['docs/references.md'],
  }).pipe(Schema.optionalKey),
  when: StopWhenSchema.annotate({
    description: 'When the check runs: `touched`, when the session holds a Touch; `changed`, also when `git status` shows a changed file; `always`, at every stop.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed<'touched'>('touched'))),
});

/**
 * The options of the references check.
 */
export type ReferencesOptions = typeof ReferencesOptionsSchema.Type;
