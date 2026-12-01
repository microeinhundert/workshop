import { Array, Effect, Option, pipe, Schema, String } from 'effect';

import { BranchListSchema, type Copies, CopiesSchema, DEFAULT_COPIES, DEFAULT_PROTECTED_BRANCHES, listed, originalBranch } from '#src/features/git/model/branch-conventions.ts';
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
 * - `protectedBranches`: the shared branches, on which a commit is refused unless `allowOnProtectedWhen` allows it.
 * - `checkOn`: `first_commit` judges the name only while the branch has no commit of its own, so a rename is still
 *   cheap; `every_commit` judges it at each.
 * - `baseCandidates`: the revisions the branch's own commits are counted from, the first that exists.
 * - `forgeRemote`: a repository without this remote is a scratch repository and is left alone.
 * - `copies`: the suffixes of a branch's copies, which the name is judged without.
 */
export const BranchNameOptionsSchema = Schema.Struct({
  allowOnProtectedWhen: Schema.Array(ProtectedAllowanceSchema).pipe(Schema.withDecodingDefaultKey(Effect.succeed(['branch_created_in_same_command', 'merge_in_progress']))),
  baseCandidates: BranchListSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(['origin/develop', 'develop', 'origin/main', 'main', 'origin/staging', 'staging']))),
  checkOn: Schema.Literals(['every_commit', 'first_commit']).pipe(Schema.withDecodingDefaultKey(Effect.succeed('first_commit'))),
  copies: CopiesSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_COPIES))),
  deployBranches: BranchListSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  exempt: Schema.Array(RegExpTextSchema).pipe(Schema.withDecodingDefaultKey(Effect.succeed(['^release-']))),
  forgeRemote: Schema.NonEmptyString.pipe(Schema.withDecodingDefaultKey(Effect.succeed('origin'))),
  protectedBranches: BranchListSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_PROTECTED_BRANCHES))),
  slugPattern: RegExpTextSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed('^[a-z][a-z0-9]*-[0-9]+(-[a-z0-9]+)*$'))),
  taskTypes: BranchListSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(['chore', 'epic', 'feature', 'fix', 'refactor']))),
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
