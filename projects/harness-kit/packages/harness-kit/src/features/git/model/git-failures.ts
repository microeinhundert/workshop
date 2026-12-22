import { unfinishedReport } from '@microeinhundert/effect-kit';
import type { GitFailed } from '@microeinhundert/git';
import { Array, Predicate, Schema, String } from 'effect';

import { printedLine, shownName } from '#src/shared/model/printed-text.ts';

/**
 * A git read that gave no answer: git could not be started, was ended by a signal, ran out of time or printed something
 * else than what it was asked for. A Policy that needs the answer fails with it, so its fail mode decides the call,
 * rather than reading it as a value that is unset. Made by {@link gitReadFailed}.
 */
export class GitReadFailed extends Schema.TaggedError<
  GitReadFailed,
  {
    readonly brand: unique symbol;
  }
>()('GitReadFailed', {
  asked: Schema.String,
  message: Schema.String,
  problem: Schema.String,
}) {}

/**
 * A git read that was asked something in a folder and gave no answer.
 */
interface UnansweredRead {
  readonly args: readonly string[];
  readonly folder: string;
  readonly problem: string;
}

/**
 * The failure of a git read that gave no answer, naming the command, its folder and the problem.
 */
export const gitReadFailed = ({ args, folder, problem }: UnansweredRead) => {
  const asked = shownName(`git ${Array.join(args, ' ')} in ${folder}`);

  return GitReadFailed.make({
    asked,
    message: `${asked} gave no answer: ${problem}`,
    problem,
  });
};

/**
 * The problem a failed git command names: what git wrote where it refused, or why it did not run to its end.
 */
const problemOf = ({ reason }: GitFailed) => {
  if (!Predicate.isTagged(reason, 'GitRefused')) {
    return unfinishedReport('it', reason).message;
  }

  const said = String.trim(reason.stderr);

  if (String.isEmpty(said)) {
    return reason.message;
  }

  return `${reason.message}: ${said}`;
};

/**
 * A failed git command as the read that gave no answer.
 */
export const unansweredCommand = (failure: GitFailed) => {
  return gitReadFailed({
    args: failure.args,
    folder: failure.folder,
    problem: problemOf(failure),
  });
};

/**
 * A git read that gave no answer as one line for an agent to read: what git was asked, then the problem, each cut to a
 * length of its own ({@link printedLine}). A long branch or folder in the first so leaves the second whole, and two
 * problems of one command never print as the same.
 */
export const printedReadFailure = ({ asked, problem }: GitReadFailed) => {
  return `${printedLine(asked)} gave no answer: ${printedLine(problem)}`;
};
