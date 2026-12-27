import { Option } from 'effect';

import type { PullRequest } from '#src/features/forge/model/forge-records.ts';
import { headBranchView } from '#src/features/github/model/gh-pull-request.ts';
import { printedPush } from '#src/shared/model/printed-push.ts';
import { commandSpan, UNNAMABLE } from '#src/shared/model/printed-text.ts';

/**
 * A branch whose commits its pull request lacks, and whether it is checked out in its working copy.
 */
interface UnpushedRequest {
  readonly branch: string;
  readonly checkedOut: boolean;
  readonly pullRequest: Pick<PullRequest, 'head' | 'number'>;
}

/**
 * The push that brings a branch's commits to its pull request, from `HEAD` when the branch is checked out, or what to
 * do where a command cannot name one of the two: the pull request's branch is named by the forge, whose text may hold
 * anything.
 */
export const requestPush = ({ branch, checkedOut, pullRequest }: UnpushedRequest, remote: string) => {
  /**
   * The push of a local branch, or of `HEAD`, to the pull request's.
   */
  const pushOf = (source: Option.Option<string>) => {
    return printedPush({
      remote,
      source,
      target: Option.some(pullRequest.head),
      tracks: false,
    });
  };

  const fromHead = pushOf(Option.none());

  if (Option.isNone(fromHead)) {
    return `no command here can name the branch to push to. \`${headBranchView(pullRequest.number)}\` shows it.`;
  }

  if (checkedOut) {
    return fromHead.value;
  }

  return Option.getOrElse(pushOf(Option.some(branch)), () => {
    return `this branch's name ${UNNAMABLE}. Check it out, then run ${commandSpan(fromHead.value)}.`;
  });
};
