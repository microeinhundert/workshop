import { Array, Effect, Option, pipe, Schema, String } from 'effect';

import { BranchListSchema, type Copies, CopiesSchema, DEFAULT_COPIES, listed, originalBranch } from '#src/features/git/model/branch-conventions.ts';
import { checkedRegExp, type RegExpText, RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * When a commit on a shared branch is allowed: while a merge is in progress (`merge_in_progress`), or when the same
 * command line opened a new branch first, in an unbroken `&&` chain (`branch_created_in_same_command`).
 */
export const ProtectedAllowanceSchema = Schema.Literals(['branch_created_in_same_command', 'merge_in_progress']);

/**
 * The options of `branch-name`:
 *
 * - `taskTypes`, `slugPattern`: a branch is named `<task type>/<slug>`, the slug opening with a lowercased issue key.
 * - `exempt`: patterns of names that need no such name (`^release-`); `deployBranches`: globs of deploy branches, which
 *   pass too, beside those of the repository's project.
 * - `protectedBranches`: the shared branches, on which a commit is refused unless `allowOnProtectedWhen` allows it; the
 *   repository's default branch alone unless named (`sharedBranches`).
 * - `checkOn`: `first_commit` judges the name only while the branch has no commit of its own, so a rename is still
 *   cheap; `every_commit` judges it at each.
 * - `baseCandidates`: the revisions the branch's own commits are counted from, the first that exists; the default
 *   branch on the forge remote, then locally, unless named.
 * - `forgeRemote`: a repository that neither has this remote configured nor holds refs of it is a scratch repository
 *   and is left alone.
 * - `copies`: the suffixes of a branch's copies, which the name is judged without.
 */
export const BranchNameOptionsSchema = Schema.Struct({
  allowOnProtectedWhen: Schema.Array(ProtectedAllowanceSchema)
    .annotate({
      description: 'When a commit on a shared branch is allowed: while a merge is in progress (`merge_in_progress`), or when the same command line opened a new branch first (`branch_created_in_same_command`).',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(['branch_created_in_same_command', 'merge_in_progress']))),
  baseCandidates: Schema.optionalKey(
    BranchListSchema.annotate({
      description: "The revisions the branch's own commits are counted from, the first that exists; the default branch on the forge remote, then locally, when absent.",
    }),
  ),
  checkOn: Schema.Literals(['every_commit', 'first_commit'])
    .annotate({
      description: '`first_commit` judges the name only while the branch has no commit of its own; `every_commit` judges it at each commit.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed('first_commit'))),
  copies: CopiesSchema.annotate({
    description: "The suffixes of a branch's copies, which the name is judged without.",
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_COPIES))),
  deployBranches: BranchListSchema.annotate({
    description: "Globs of deploy branches, which need no such name, beside those of the repository's project.",
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  exempt: Schema.Array(RegExpTextSchema)
    .annotate({
      description: 'Patterns of branch names that need no `<task type>/<slug>` name.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(['^release-']))),
  forgeRemote: Schema.NonEmptyString.annotate({
    description: "The forge's remote; a repository that neither has it configured nor holds refs of it is a scratch repository and is left alone.",
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('origin'))),
  protectedBranches: Schema.optionalKey(
    BranchListSchema.annotate({
      description: "The shared branches, on which a commit is refused unless `allowOnProtectedWhen` allows it; the repository's default branch alone when absent.",
    }),
  ),
  slugPattern: RegExpTextSchema.annotate({
    description: 'The pattern the slug after the task type must match, opening with a lowercased issue key.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('^[a-z][a-z0-9]*-[0-9]+(-[a-z0-9]+)*$'))),
  taskTypes: BranchListSchema.annotate({
    description: 'The task types a branch name may start with, `<task type>/<slug>`.',
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(['chore', 'epic', 'feature', 'fix', 'refactor']))),
});

/**
 * The decoded options of `branch-name`.
 */
export type BranchNameOptions = typeof BranchNameOptionsSchema.Type;

/**
 * The opening of a slug that names its issue: a lowercased issue key.
 */
const ISSUE_KEY_OPENING = /^[a-z][a-z0-9]*-[0-9]+/u;

/**
 * What a branch's naming is judged by: the options, and the deploy branches of the repository's project.
 */
export interface NamingRules {
  readonly copies: Copies;
  readonly exempt: readonly RegExpText[];
  readonly slugPattern: RegExpText;
  readonly taskTypes: readonly string[];
}

/**
 * Whether a branch needs no conventional name: an exempt pattern or a deploy branch glob matches it.
 */
export const exemptBranch = (name: string, exempt: readonly RegExpText[], deployBranches: readonly string[]) => {
  const patterned = Array.some(exempt, (pattern) => {
    return checkedRegExp(pattern).test(name);
  });

  return patterned || listed(deployBranches, name);
};

/**
 * The fault of a named branch's prefix and slug, if any.
 */
const slugFault = (prefix: string, slug: string, rules: NamingRules) => {
  if (!Array.contains(rules.taskTypes, prefix)) {
    return Option.some(`its prefix ${prefix} is not a task type (${Array.join(rules.taskTypes, ', ')})`);
  }

  if (!ISSUE_KEY_OPENING.test(slug)) {
    return Option.some(`its slug ${slug} does not open with a lowercased issue key, such as abc-123`);
  }

  if (!checkedRegExp(rules.slugPattern).test(slug)) {
    return Option.some(`its slug ${slug} holds characters other than lowercase letters, digits and single hyphens`);
  }

  return Option.none();
};

/**
 * The one fault of a branch name that is not `<task type>/<slug>`, judged without its copy suffixes; none when it is
 * well named.
 */
export const nameFault = (name: string, rules: NamingRules): Option.Option<string> => {
  const original = originalBranch(name, rules.copies);

  return pipe(
    original,
    String.indexOf('/'),
    Option.match({
      onNone: () => {
        return Option.some(`it has no task-type prefix (${Array.join(rules.taskTypes, ', ')})`);
      },
      onSome: (separator) => {
        return slugFault(pipe(original, String.slice(0, separator)), pipe(original, String.slice(separator + 1)), rules);
      },
    }),
  );
};
