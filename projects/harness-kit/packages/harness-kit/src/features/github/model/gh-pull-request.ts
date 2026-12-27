// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

/**
 * The words a command of GitHub's CLI on pull requests starts with (`gh pr create`): its program and its group.
 */
export const GH_PULL_REQUEST_CLI = {
  group: 'pr',
  program: 'gh',
};

/**
 * The command that opens a pull request when the options give no `createHint`.
 */
export const DEFAULT_CREATE_HINT = 'gh pr create --draft --base {base} --title "<the issue’s title>" --body-file <file>';

/**
 * The command that writes a pull request's body to a file.
 */
export const bodyDownload = (number: number, file: string) => {
  return `gh pr view ${number} --json body -q .body > ${file}`;
};

/**
 * The command that replaces a pull request's body with a file's text.
 */
export const bodyUpload = (number: number, file: string) => {
  return `gh pr edit ${number} --body-file ${file}`;
};

/**
 * The command that shows the branch a pull request merges from.
 */
export const headBranchView = (number: number) => {
  return `gh pr view ${number} --json headRefName`;
};

/**
 * The command that takes a pull request out of draft.
 */
export const draftRelease = (number: number) => {
  return `gh pr ready ${number}`;
};
