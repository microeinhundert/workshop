// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Effect, Match, Number, Option, pipe, Schema, String } from 'effect';

import { branchListOf, listed } from '#src/features/git/model/branch-conventions.ts';

/**
 * How a change lands on its target: `squash` (one new commit), `rebase` (the commits replayed) or `merge` (a merge
 * commit).
 */
export const MergeMethodSchema = Schema.Literals(['merge', 'rebase', 'squash']);

/**
 * A merge method.
 */
export type MergeMethod = typeof MergeMethodSchema.Type;

/**
 * A merge-method rule: the methods `forbid` names may not land on the branches `onto` names (globs).
 */
export const MergeMethodRuleSchema = Schema.Struct({
  forbid: Schema.Array(MergeMethodSchema).annotate({
    description: 'The merge methods that may not land on the branches `onto` names.',
  }),
  onto: branchListOf('staging').annotate({
    description: 'The branches, names or globs, the rule applies to, such as `staging` or `release/*`.',
  }),
});

/**
 * The options of `merge-method`, as a configuration writes them. Each option's meaning and default are on the option
 * itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the docs
 * site's option tables render.
 */
export const MergeMethodOptionsSchema = Schema.Struct({
  rules: Schema.Array(MergeMethodRuleSchema)
    .annotate({
      description: "The rules, each the merge methods it forbids onto the branches it names, such as `{ onto: ['staging'], forbid: ['squash'] }`.",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
});

/**
 * The decoded options of `merge-method`.
 */
export type MergeMethodOptions = typeof MergeMethodOptionsSchema.Type;

/**
 * Whether the rules forbid a method onto a target branch.
 */
export const forbidsOnto = (options: MergeMethodOptions, method: MergeMethod, target: string) => {
  return Array.some(options.rules, (rule) => {
    return Array.contains(rule.forbid, method) && listed(rule.onto, target);
  });
};

/**
 * Whether the rules forbid a method onto any branch.
 */
export const forbidsAnywhere = (options: MergeMethodOptions, method: MergeMethod) => {
  return Array.some(options.rules, (rule) => {
    return Array.contains(rule.forbid, method);
  });
};

/**
 * The options of `git merge` that take the next word as their value.
 */
const GIT_MERGE_VALUE_OPTIONS = ['-F', '-X', '-m', '-s', '--file', '--into-name', '--message', '--strategy', '--strategy-option'];

/**
 * The options of `gh pr merge` that take the next word as their value.
 */
const GH_MERGE_VALUE_OPTIONS = ['-A', '-F', '-R', '-b', '-t', '--author-email', '--body', '--body-file', '--match-head-commit', '--repo', '--subject'];

/**
 * The first positional word of a command's arguments, skipping its options and the values of those that take one.
 */
export const firstPositional = (args: readonly string[], valueOptions: readonly string[]): Option.Option<string> => {
  if (!Array.isReadonlyArrayNonEmpty(args)) {
    return Option.none();
  }

  const word = Array.headNonEmpty(args);
  const rest = Array.tailNonEmpty(args);

  if (Array.contains(valueOptions, word)) {
    return firstPositional(Array.drop(rest, 1), valueOptions);
  }

  if (pipe(word, String.startsWith('-'))) {
    return firstPositional(rest, valueOptions);
  }

  return Option.some(word);
};

/**
 * A merge a command line asks for: its method and what it merges (the ref of a `git merge`, the pull request of a
 * `gh pr merge`, none for the current branch's).
 */
export interface RequestedMerge {
  readonly method: MergeMethod;
  readonly subject: Option.Option<string>;
}

/**
 * The merge a `git merge` asks for, from its arguments: `--squash` squashes, anything else merges.
 */
export const gitMerge = (args: readonly string[]): RequestedMerge => {
  return {
    method: Array.contains(args, '--squash') ? 'squash' : 'merge',
    subject: firstPositional(args, GIT_MERGE_VALUE_OPTIONS),
  };
};

/**
 * The method a `gh pr merge` flag chooses, if it chooses one.
 */
const ghMethodFlag = (word: string) => {
  return Match.value(word).pipe(
    Match.whenOr('--squash', '-s', () => {
      return Option.some<MergeMethod>('squash');
    }),
    Match.whenOr('--rebase', '-r', () => {
      return Option.some<MergeMethod>('rebase');
    }),
    Match.whenOr('--merge', '-m', () => {
      return Option.some<MergeMethod>('merge');
    }),
    Match.orElse(() => {
      return Option.none<MergeMethod>();
    }),
  );
};

/**
 * The merge a `gh pr merge` asks for, from the words after `merge`; none without a method flag, which leaves the choice
 * to `gh`.
 */
export const ghPullRequestMerge = (args: readonly string[]): Option.Option<RequestedMerge> => {
  const optionWords = Array.takeWhile(args, (arg) => {
    return arg !== '--';
  });

  return pipe(
    Array.findLast(Array.map(optionWords, ghMethodFlag), Option.isSome),
    Option.flatten,
    Option.map((method) => {
      return {
        method,
        subject: firstPositional(args, GH_MERGE_VALUE_OPTIONS),
      };
    }),
  );
};

/**
 * A pull request's URL, ending in its number.
 */
const PULL_REQUEST_URL = /\/pull\/(\d+)\/?$/u;

/**
 * The pull request number a `gh pr merge` argument names: a number, or the number a pull request URL ends in; none for
 * a branch name.
 */
export const pullRequestNumber = (subject: string) => {
  const written = /^\d+$/u.test(subject) ? Option.some(subject) : pipe(subject, String.match(PULL_REQUEST_URL), Option.flatMap(Array.get(1)));

  return Option.flatMap(written, Number.parse);
};

/**
 * The options `gh` takes before and after `pr` that name the repository, with their values.
 */
const REPOSITORY_OPTIONS = ['-R', '--repo'];

/**
 * The words after the repository options that open them, with their values.
 */
const afterRepository = (rest: readonly string[]): readonly string[] => {
  const first = Array.head(rest);

  if (
    Option.exists(first, (word) => {
      return Array.contains(REPOSITORY_OPTIONS, word);
    })
  ) {
    return afterRepository(Array.drop(rest, 2));
  }

  if (Option.exists(first, String.startsWith('--repo='))) {
    return afterRepository(Array.drop(rest, 1));
  }

  return rest;
};

/**
 * The words of a `gh` command after its command group's verb, if the words are `gh [-R repo] <group> [-R repo] <verb>
 * …`.
 */
export const ghVerbArgs = (words: readonly string[], group: string, verb: string): Option.Option<readonly string[]> => {
  const afterGroup = afterRepository(Array.drop(words, 1));

  if (!Option.contains(Array.head(afterGroup), group)) {
    return Option.none();
  }

  const afterVerb = afterRepository(Array.drop(afterGroup, 1));

  return pipe(
    Array.head(afterVerb),
    Option.filter((word) => {
      return word === verb;
    }),
    Option.as(Array.drop(afterVerb, 1)),
  );
};
