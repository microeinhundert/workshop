import { type GitFailed, gitText } from '@microeinhundert/git';
import { Duration, Effect, Function, Match, Option, Path, String } from 'effect';

import { CommentGitUnanswered } from '#src/features/comments/model/comment-failures.ts';

/**
 * How long a question to git may take: each reads the working copy's index or one difference.
 */
export const GIT_DEADLINE = Duration.seconds(30);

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
 * A question to git whose failure says, in git's own words and with what to do where that is known, that the check of
 * comments has no answer; a question that a person's input is part of says what to do where git refuses it.
 */
export const askGit = (onRefusal: Option.Option<string> = Option.none()) => {
  return Effect.mapError((failure: GitFailed) => {
    const said = `comments: ${failure.message}`;

    return CommentGitUnanswered.make({
      message: Option.match(nextStep(failure, onRefusal), {
        onNone: Function.constant(said),
        onSome: (step) => {
          return `${said}. ${step}`;
        },
      }),
    });
  });
};

/**
 * The folder of the repository a stage lies in, as seen from the stage's.
 */
export const repositoryFolder = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;
  const up = yield* gitText(root, ['rev-parse', '--show-cdup'], GIT_DEADLINE).pipe(askGit());

  return path.resolve(root, up);
});
