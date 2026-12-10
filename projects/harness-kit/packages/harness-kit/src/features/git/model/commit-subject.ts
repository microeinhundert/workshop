// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Effect, Function, Option, pipe, Schema, String } from 'effect';

/**
 * The subject rules: `no_repeat_on_branch` (no subject twice among the branch's own commits) and `not_branch_slug` (a
 * subject that only restates the branch's slug, the issue's identifier, says nothing of the change).
 */
export const SubjectRuleSchema = Schema.Literals(['no_repeat_on_branch', 'not_branch_slug']);

/**
 * The options of `commit-subject`, as a configuration writes them. Each option's meaning and default are on the option
 * itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the docs
 * site's option tables render.
 */
export const CommitSubjectOptionsSchema = Schema.Struct({
  baseCandidates: Schema.Array(
    Schema.NonEmptyString.annotate({
      examples: ['origin/main'],
    }),
  )
    .annotate({
      description: "Where the branch's own commits start when `origin/HEAD` names no default branch, the first that exists.",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(['origin/main']))),
  rules: Schema.Array(SubjectRuleSchema)
    .annotate({
      description: "The checks: `no_repeat_on_branch` objects to a subject an earlier commit of the branch has, `not_branch_slug` to one that only restates the branch's issue identifier.",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(['no_repeat_on_branch', 'not_branch_slug']))),
  skipPrefixes: Schema.Array(
    Schema.NonEmptyString.annotate({
      examples: ['fixup!'],
    }),
  )
    .annotate({
      description: 'The subject prefixes git writes for fix-ups, whose commits pass.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(['amend!', 'fixup!', 'squash!']))),
});

/**
 * The decoded options of `commit-subject`.
 */
export type CommitSubjectOptions = typeof CommitSubjectOptionsSchema.Type;

/**
 * Text as a slug: lowercase, every run of other characters than letters and digits one `-`, none at either end.
 */
const slug = (text: string) => {
  return pipe(text, String.toLowerCase, String.replaceAll(/[^a-z0-9]+/gu, '-'), String.replaceAll(/^-+|-+$/gu, ''));
};

/**
 * Whether a subject passes without a judgment: empty, or a fix-up git writes.
 */
export const skippedSubject = (subject: string, options: CommitSubjectOptions) => {
  return (
    String.isEmpty(String.trim(subject)) ||
    Array.some(options.skipPrefixes, (prefix) => {
      return pipe(subject, String.startsWith(prefix));
    })
  );
};

/**
 * What a new commit is judged by: its subject, its branch and the subjects of the branch's earlier commits.
 */
export interface SubjectContext {
  readonly branch: string;
  readonly earlier: readonly string[];
  readonly subject: string;
}

/**
 * The problems a new commit's subject has under the configured rules.
 */
export const subjectProblems = (context: SubjectContext, rules: readonly (typeof SubjectRuleSchema.Type)[]) => {
  const slugText = pipe(
    context.branch,
    String.indexOf('/'),
    Option.match({
      onNone: Function.constant(context.branch),
      onSome: (separator) => {
        return pipe(context.branch, String.slice(separator + 1));
      },
    }),
  );

  const repeated = Array.contains(rules, 'no_repeat_on_branch') && Array.contains(context.earlier, context.subject);
  const restated = Array.contains(rules, 'not_branch_slug') && slug(context.subject) === slug(slugText);

  return [...(repeated ? ['it repeats the subject of an earlier commit on this branch'] : []), ...(restated ? ['it only restates the branch’s issue identifier'] : [])];
};
