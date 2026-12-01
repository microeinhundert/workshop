import { Effect, pipe, Result, Schema, String } from 'effect';

import { BranchListSchema, type Copies, CopiesSchema, DEFAULT_PROTECTED_BRANCHES } from '#src/features/git/model/branch-conventions.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * What the pull request checks share: `protectedBranches`, globs of the shared branches work is cut from and merged
 * into, never judged themselves (default `develop`, `main`, `staging`; the deploy branches of the repository's project
 * are never judged either); `remote`, the remote branches are pushed to (default `origin`); and `copies`, how a
 * worktree's copy of a branch is named, so it answers for its original's pull request.
 */
interface SharedOptions {
  readonly copies: Copies;
  readonly protectedBranches: readonly string[];
  readonly remote: string;
}

/**
 * The PR-exists section: `integrationBranches`, globs of integration branches a work branch may be cut from and target
 * (default `epic/*`); `createHint`, the command that opens the pull request, with `{base}` and `{branch}` in place;
 * `seenMinutes`, how long a branch found with a pull request is not asked about again (default 60).
 */
const ExistsSectionSchema = Schema.Struct({
  createHint: Schema.NonEmptyString.pipe(Schema.withDecodingDefaultKey(Effect.succeed('gh pr create --draft --base {base} --title "<the issue’s title>" --body-file <file>'))),
  integrationBranches: BranchListSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(['epic/*']))),
  seenMinutes: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)).pipe(Schema.withDecodingDefaultKey(Effect.succeed(60))),
});

/**
 * The options of the PR-exists check.
 */
export type PrExistsOptions = SharedOptions & typeof ExistsSectionSchema.Type;

/**
 * A way a pull request falls behind its branch: commits not pushed (`ahead`), a body last edited before the newest
 * commit (`stale_body`), an unresolved review thread without an `open` answer (`open_threads`), a draft whose finish
 * comment says it is ready at its head (`ready_when_finished`).
 */
export const CurrencyCheckSchema = Schema.Literals(['ahead', 'open_threads', 'ready_when_finished', 'stale_body']);

/**
 * A way a pull request falls behind its branch.
 */
export type CurrencyCheck = typeof CurrencyCheckSchema.Type;

/**
 * The PR-current section: `checks`, the ways it looks for (default all four); `threadMarker`, the marker of a thread's
 * answer, whose first group is `open` (the thread stays open on purpose) or another word such as `fixed` (default
 * `<!-- harness-thread: (open|fixed) -->`); `finishMarker` and `readyVerdict`, the finish comment's marker, and the word
 * the line after it starts with when the pull request is ready, followed by the head it was judged at (`ready 1a2b3c4`,
 * at least 7 characters).
 */
const CurrencySectionSchema = Schema.Struct({
  checks: Schema.Array(CurrencyCheckSchema).pipe(Schema.withDecodingDefaultKey(Effect.succeed(CurrencyCheckSchema.literals))),
  finishMarker: Schema.NonEmptyString.pipe(Schema.withDecodingDefaultKey(Effect.succeed('<!-- harness-finish -->'))),
  readyVerdict: Schema.NonEmptyString.pipe(Schema.withDecodingDefaultKey(Effect.succeed('ready'))),
  threadMarker: RegExpTextSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed('<!-- harness-thread: (open|fixed) -->'))),
});

/**
 * The options of the PR-current check.
 */
export type PrCurrentOptions = SharedOptions & typeof CurrencySectionSchema.Type;

/**
 * A command after which a pull request's body is read back: `gh pr create` or `gh pr edit`.
 */
const BodyCommandSchema = Schema.Literals(['create', 'edit']);

/**
 * A first-line pattern as a configuration writes it: a regular expression once `{issue_url}` stands for the pattern of
 * an issue's URL, refused at decoding unless it then compiles (with the `u` flag).
 */
const FirstLineSchema = Schema.NonEmptyString.check(
  Schema.makeFilter((text) => {
    const compiled = Result.try(() => {
      return new RegExp(pipe(text, String.replaceAll('{issue_url}', '(?:)')), 'u');
    });

    return Result.isSuccess(compiled) || `is not a regular expression: ${text}`;
  }),
);

/**
 * The PR-body section: `firstLine`, the pattern the first non-blank line of a pull request's body must match, with
 * `{issue_url}` standing for the URL of any issue of the tracker (default `^{issue_url}$`, a bare link to the issue);
 * `enforceOn`, the commands after which the body is read back (default `create` and `edit`).
 */
const BodySectionSchema = Schema.Struct({
  enforceOn: Schema.Array(BodyCommandSchema).pipe(Schema.withDecodingDefaultKey(Effect.succeed(BodyCommandSchema.literals))),
  firstLine: FirstLineSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed('^{issue_url}$'))),
});

/**
 * The options of the PR-body check.
 */
export type PrBodyOptions = typeof BodySectionSchema.Type;

/**
 * A section of the pull request checks: its options (each with defaults, `{}` for all of them), or `false`, which
 * switches it off.
 */
const section = <Section>(schema: Schema.Codec<Section, object>) => {
  return Schema.Union([Schema.Literal(false), schema]).pipe(Schema.withDecodingDefaultKey(Effect.succeed({})));
};

/**
 * The options of the pull request checks (P13), as a configuration writes them: the options they share
 * ({@link SharedOptions}) and a section per check, each on unless it is `false`:
 *
 * - `exists`: every touched work branch with commits beyond the branches it was cut from has a pull request, or pushes
 *   to its worktree sibling's.
 * - `currency`: the open pull request of every touched branch is current.
 * - `body`: after a create or an edit, the body opens with the configured first line.
 */
export const PullRequestOptionsSchema = Schema.Struct({
  body: section(BodySectionSchema),
  copies: CopiesSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  currency: section(CurrencySectionSchema),
  exists: section(ExistsSectionSchema),
  protectedBranches: BranchListSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_PROTECTED_BRANCHES))),
  remote: Schema.NonEmptyString.pipe(Schema.withDecodingDefaultKey(Effect.succeed('origin'))),
});

/**
 * The options of the pull request checks.
 */
export type PullRequestOptions = typeof PullRequestOptionsSchema.Type;
