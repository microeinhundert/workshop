/**
 * The CLI's own secrets, removed from the environment of every process it starts that runs the pull request's code
 * or Claude's specs (Playwright and the start command it runs): a spec steered by the pull request could otherwise read
 * the API key or a GitHub token.
 */
export const WITHHELD_SECRETS = {
  ANTHROPIC_API_KEY: undefined,
  GH_TOKEN: undefined,
  GITHUB_TOKEN: undefined,
};
