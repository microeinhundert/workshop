import { headCommit } from '#tests/helpers/repository-pull-request-answers.ts';

/**
 * The plain merge of a pull request of the tests, squashed and pinned
 * to a commit, which is its head commit unless told otherwise.
 */
export const mergeOf = (number: number, pin = headCommit(number)) => {
  return `gh pr merge ${number} --squash --match-head-commit ${pin}`;
};

/**
 * The endpoint of the repository that merges a pull request: the one place of the tests that names the repository.
 */
export const mergeEndpoint = (number: number) => {
  return `repos/microeinhundert/workshop/pulls/${number}/merge`;
};

/**
 * The start of a merge through GitHub's REST API: the {@link mergeEndpoint}
 * behind the method that merges, for the fields to follow.
 */
export const apiMerge = (number: number) => {
  return `gh api -X PUT ${mergeEndpoint(number)}`;
};

/**
 * The same merge as {@link mergeOf} through GitHub's REST API.
 */
export const apiMergeOf = (number: number, pin = headCommit(number)) => {
  return `${apiMerge(number)} -f merge_method=squash -f sha=${pin}`;
};
