/**
 * The command of GitHub's CLI that checks a pull request out, for a person to run.
 */
export const checkoutCommand = (pullRequest: number) => {
  return `gh pr checkout ${pullRequest}`;
};
