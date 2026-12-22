import { Array, Function, Option, pipe } from 'effect';

import { shellWord } from '#src/shared/model/printed-text.ts';

/**
 * A push a message prints.
 */
interface Push {
  readonly remote: string;
  /**
   * The local branch pushed; none for what is checked out, `HEAD`.
   */
  readonly source: Option.Option<string>;
  /**
   * The branch of the remote pushed to; none for the one of the source's own name.
   */
  readonly target: Option.Option<string>;
  /**
   * Whether the push also makes the target the upstream of the source (`-u`).
   */
  readonly tracks: boolean;
}

/**
 * A name git takes for a branch, as `git check-ref-format` has it; a control character, which it refuses too, is left
 * to {@link shellWord}. A name of the forge's may be none, such as an empty one or `owner:topic`, which git would
 * split.
 */
const BRANCH_NAME = /^(?!.*(?:\.\.|@\{|\/\/|\/\.|\.lock(?:\/|$)))(?![./])[^ ~^:?*[\\]+(?<![./])$/su;

/**
 * A branch by its full name, which git reads as nothing else: `@`, `tag`, `heads/main`, `v1` beside a tag and a leading
 * dash or plus are each another thing by the name alone, and none of it can be told from the name. None for a name that
 * is no branch's ({@link BRANCH_NAME}).
 */
const fullName = (folder: string) => {
  return (branch: string) => {
    return Option.liftPredicate(`${folder}/${branch}`, () => {
      return BRANCH_NAME.test(branch);
    });
  };
};

/**
 * What a push pushes and where: `HEAD` alone, which names no branch, or both sides in full.
 */
const refspec = ({ source, target }: Push) => {
  const to = Option.orElse(target, Function.constant(source));

  if (Option.isNone(to)) {
    return Option.some('HEAD');
  }

  const from = Option.match(source, {
    onNone: () => {
      return Option.some('HEAD');
    },
    onSome: fullName('refs/heads'),
  });

  return Option.zipWith(from, fullName('refs/heads')(to.value), (pushed, branch) => {
    return `${pushed}:${branch}`;
  });
};

/**
 * The `git push` a message prints, each name one word of the shell that git reads as the branch it is; none where a
 * name cannot be printed or is no branch's, and the message then says what to do without it.
 */
export const printedPush = (push: Push) => {
  return Option.map(Option.all([shellWord(push.remote), Option.flatMap(refspec(push), shellWord)]), (words) => {
    return Array.join(['git push', ...(push.tracks ? ['-u'] : []), ...words], ' ');
  });
};

/**
 * The `git merge` of a remote's branch, as it was last fetched, that a message prints, named in full as
 * {@link printedPush} names one; none where it cannot be named.
 */
export const printedMerge = (remote: string, branch: string) => {
  return pipe(
    fullName(`refs/remotes/${remote}`)(branch),
    Option.flatMap(shellWord),
    Option.map((word) => {
      return `git merge ${word}`;
    }),
  );
};
