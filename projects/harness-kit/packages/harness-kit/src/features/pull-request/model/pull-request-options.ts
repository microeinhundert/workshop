// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Effect, pipe, Schema, String } from 'effect';

import { branchListOf, BranchListSchema, type Copies, CopiesSchema } from '#src/features/git/model/branch-conventions.ts';
import { RemoteNameSchema } from '#src/features/git/model/remote-name.ts';
import { unexpressedCheck } from '#src/shared/model/json-schema-check.ts';
import { compilesAsRegExp, RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * What the pull request checks share.
 */
interface SharedOptions {
  /**
   * How a worktree's copy of a branch is named, so it answers for its original's pull request.
   */
  readonly copies: Copies;
  /**
   * Globs of the shared branches work is cut from and merged into, never judged themselves (default: the repository's
   * default branch, which `<remote>/HEAD` names, else `main`; the deploy branches of the repository's project are never
   * judged either).
   */
  readonly protectedBranches?: readonly string[];
  /**
   * The remote branches are pushed to (default `origin`).
   */
  readonly remote: string;
}

/**
 * The command that opens a pull request when the options give no `createHint`.
 */
export const DEFAULT_CREATE_HINT = 'gh pr create --draft --base {base} --title "<the issue’s title>" --body-file <file>';

/**
 * The PR-exists section: `integrationBranches`, globs of integration branches a work branch may be cut from and target
 * (default `epic/*`); `createHint`, the command that opens the pull request, with `{base}` and `{branch}` in place;
 * `seenMinutes`, how long a branch found with a pull request is not asked about again (default 60).
 */
const ExistsSectionSchema = Schema.Struct({
  createHint: Schema.NonEmptyString.annotate({
    description: 'The command that opens the pull request, with `{base}` and `{branch}` standing for the base and the branch; a name that a shell or the command could read as something else is not filled in.',
    examples: ['gh pr create --draft --base {base} --title "<the issue’s title>" --body-file <file>'],
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_CREATE_HINT))),
  integrationBranches: branchListOf('epic/*')
    .annotate({
      description: 'Globs of the integration branches a work branch may be cut from and target.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(['epic/*']))),
  seenMinutes: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
    .annotate({
      description: 'How many minutes a branch found with a pull request is not asked about again.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(60))),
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
const CurrencyCheckSchema = Schema.Literals(['ahead', 'open_threads', 'ready_when_finished', 'stale_body']);

/**
 * The token of `finishAuthors` that stands for the login of the pull request's author.
 */
export const AUTHOR_TOKEN = 'author';

/**
 * The check that a finish pattern has a named group `sha`, the head a finish comment says it judged.
 */
const hasShaGroup = Schema.makeFilter(
  (text: string) => {
    return /\(\?<sha>/u.test(text) || `has no named group (?<sha>…): ${text}`;
  },
  {
    toJsonSchema: unexpressedCheck,
  },
);

/**
 * The PR-current section: `checks`, the ways it looks for (default all four); `threadMarker`, the marker of a thread's
 * answer, whose first group is `open` (the thread stays open on purpose) or another word such as `fixed` (default
 * `<!-- harness-thread: (open|fixed) -->`); `finishMarker` and `readyVerdict`, the finish comment's marker, and the
 * word the line after it starts with when the pull request is ready, followed by the head it was judged at
 * (`ready 1a2b3c4`, at least 7 characters); `finishAuthors`, the logins whose finish comment counts (default
 * `['author']`, the pull request's author); `finishPattern`, a pattern with a named group `sha` that the finish
 * comment's body matches instead of the marker's line rule (default none).
 */
const CurrencySectionSchema = Schema.Struct({
  checks: Schema.Array(CurrencyCheckSchema)
    .annotate({
      description: 'The ways a pull request may fall behind its branch that are looked for: `ahead`, `stale_body`, `open_threads` and `ready_when_finished`.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(CurrencyCheckSchema.literals))),
  finishAuthors: Schema.Array(Schema.NonEmptyString)
    .annotate({
      description: "The logins whose finish comment counts, and the token `author` for the pull request's author, such as `['author', 'ci-bot']`.",
      examples: [['author', 'ci-bot']],
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed([AUTHOR_TOKEN]))),
  finishMarker: Schema.NonEmptyString.annotate({
    description: 'The marker of the finish comment, which says the pull request is ready at its head.',
    examples: ['<!-- harness-finish -->'],
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('<!-- harness-finish -->'))),
  finishPattern: Schema.optionalKey(
    RegExpTextSchema.check(hasShaGroup).annotate({
      description:
        "The pattern the finish comment's body must match to say the pull request is ready, with a named group `sha` for the head it was judged at (at least 7 characters); absent, the line after the finish marker must start with the ready verdict and the head.",
      examples: [RegExpTextSchema.make('^Reviewed and ready at (?<sha>[0-9a-f]{7,40})$')],
    }),
  ),
  readyVerdict: Schema.NonEmptyString.annotate({
    description: 'The word the line after the finish marker starts with when the pull request is ready, followed by the head it was judged at (`ready 3f2c1a9`, at least 7 characters).',
    examples: ['ready'],
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('ready'))),
  threadMarker: RegExpTextSchema.annotate({
    description: "The pattern of the marker of a review thread's answer, whose first group is `open` (the thread stays open on purpose) or another word such as `fixed`.",
    examples: [RegExpTextSchema.make('<!-- harness-thread: (open|fixed) -->')],
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('<!-- harness-thread: (open|fixed) -->'))),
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
  compilesAsRegExp((text) => {
    return pipe(text, String.replaceAll('{issue_url}', '(?:)'));
  }),
);

/**
 * The PR-body section: `firstLine`, the pattern the first non-blank line of a pull request's body must match, with
 * `{issue_url}` standing for the URL of any issue of the tracker (default `^{issue_url}$`, a bare link to the issue);
 * `enforceOn`, the commands after which the body is read back (default `create` and `edit`).
 */
const BodySectionSchema = Schema.Struct({
  enforceOn: Schema.Array(BodyCommandSchema)
    .annotate({
      description: "The commands after which a pull request's body is read back: `create` for `gh pr create`, `edit` for `gh pr edit`.",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(BodyCommandSchema.literals))),
  firstLine: FirstLineSchema.annotate({
    description: "The pattern the first non-blank line of a pull request's body must match, with `{issue_url}` standing for the URL of any issue of the tracker.",
    examples: ['^{issue_url}$'],
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('^{issue_url}$'))),
});

/**
 * The options of the PR-body check.
 */
export type PrBodyOptions = typeof BodySectionSchema.Type;

/**
 * A section of the pull request checks: its options (each with defaults, `{}` for all of them), or `false`, which
 * switches it off; described for the reference by what it checks.
 */
const section = <Section>(schema: Schema.Codec<Section, object>, description: string) => {
  return Schema.Union([Schema.Literal(false), schema])
    .annotate({
      description,
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed({})));
};

/**
 * The options of the pull request checks (P13): the options they share ({@link SharedOptions}) and a section per check,
 * as a configuration writes them. Each option's meaning and default are on the option itself, its `description`
 * annotation and decoding default, which the reference (`optionsReference`) and the docs site's option tables render.
 */
export const PullRequestOptionsSchema = Schema.Struct({
  body: section(BodySectionSchema, "After a create or an edit, the body opens with the configured first line, such as the issue's URL; `false` switches the check off."),
  copies: CopiesSchema.annotate({
    description: "The suffixes of a branch's copies.",
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  currency: section(
    CurrencySectionSchema,
    "The open pull request of every touched branch is current: it carries the branch's commits, a body edited after its last commit, no unanswered review thread, and is out of draft once marked finished; `false` switches the check off.",
  ),
  exists: section(ExistsSectionSchema, "Every touched work branch with commits beyond the branches it was cut from has a pull request, or pushes to its worktree sibling's; `false` switches the check off."),
  protectedBranches: Schema.optionalKey(
    BranchListSchema.annotate({
      description: "The shared branches, which are never judged; the repository's default branch when absent.",
    }),
  ),
  remote: RemoteNameSchema.annotate({
    description: 'The remote the branches are pushed to.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('origin'))),
});

/**
 * The options of the pull request checks.
 */
export type PullRequestOptions = typeof PullRequestOptionsSchema.Type;
