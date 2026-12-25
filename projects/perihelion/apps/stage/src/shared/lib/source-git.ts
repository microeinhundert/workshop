import { changedPaths, type GitFailed, gitStdout, gitText, mergeBase } from '@microeinhundert/git';
import { Array, Duration, Effect, Function, Match, Option, Path, pipe, String } from 'effect';

import { SourceGitUnanswered } from '#src/shared/model/source-failures.ts';

/**
 * How long a question to git may take: each reads the working copy's index or one difference.
 */
export const GIT_DEADLINE = Duration.seconds(30);

/**
 * What to do where git does not know the commit to look back to.
 */
const NEEDS_COMMIT = 'Name a commit this checkout has, and fetch it first where it is on a remote alone.';

/**
 * What to do where git answers that it is in no repository.
 */
const NEEDS_CHECKOUT = 'Run it in a git checkout of the repository.';

/**
 * What to do about a question git has no answer to: where git ran and refused it, a checkout where it is in none, and
 * else what the question calls for. None where git could not run or did not end, which another checkout does not mend,
 * nor for a git that is in none and says so in another language than English: its own words stand alone.
 */
const nextStep = ({ reason }: GitFailed, onRefusal: Option.Option<string>) => {
  return Match.value(reason).pipe(
    Match.tag('GitRefused', ({ stderr }) => {
      if (String.includes(stderr, 'not a git repository')) {
        return Option.some(NEEDS_CHECKOUT);
      }

      return onRefusal;
    }),
    Match.orElse(Option.none<string>),
  );
};

/**
 * A question to git about the sources, whose failure says, in git's own words and with what to do where that is known,
 * that it has no answer; a question that a person's input is part of says what to do where git refuses it.
 */
export const askGit = (onRefusal: Option.Option<string> = Option.none()) => {
  return Effect.mapError((failure: GitFailed) => {
    return SourceGitUnanswered.make({
      message: Option.match(nextStep(failure, onRefusal), {
        onNone: Function.constant(failure.message),
        onSome: (step) => {
          return `${failure.message}. ${step}`;
        },
      }),
    });
  });
};

/**
 * The commit to look back to for what has changed since a base: the one the base shares with `HEAD`, where the base's
 * branch went on. Fails with `SourceGitUnanswered` where git knows no such base, or no commit the two share.
 */
export const sharedCommit = Effect.fnUntraced(function* (root: string, base: string) {
  const shared = yield* mergeBase(root, base, GIT_DEADLINE).pipe(askGit(Option.some(NEEDS_COMMIT)));

  if (Option.isNone(shared)) {
    return yield* SourceGitUnanswered.make({
      message: `${base} and HEAD share no commit, so git cannot tell what has changed since it. ${NEEDS_COMMIT}`,
    });
  }

  return shared.value;
});

/**
 * The files of some folders of the stage that git does not know yet and does not ignore, each as seen from the stage's
 * folder.
 */
export const newFiles = Effect.fnUntraced(function* (root: string, folders: readonly string[]) {
  const listed = yield* gitStdout(root, ['ls-files', '--others', '--exclude-standard', '-z', '--', ...folders], GIT_DEADLINE).pipe(askGit());

  return pipe(listed, String.split('\0'), Array.filter(String.isNonEmpty));
});

/**
 * The files of the stage changed since a commit, each as seen from the stage's folder: committed since, staged, or in
 * the working copy alone, those that are gone and those git does not know yet included.
 */
export const filesChangedSince = Effect.fn('filesChangedSince')(function* (root: string, commit: string) {
  const changed = yield* changedPaths(
    root,
    {
      base: commit,
      relative: true,
    },
    GIT_DEADLINE,
  ).pipe(askGit());

  const added = yield* newFiles(root, ['.']);

  return Array.appendAll(changed, added);
});

/**
 * The folder of the repository a stage lies in, as seen from the stage's.
 */
export const repositoryFolder = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;
  const up = yield* gitText(root, ['rev-parse', '--show-cdup'], GIT_DEADLINE).pipe(askGit());

  return path.resolve(root, up);
});
