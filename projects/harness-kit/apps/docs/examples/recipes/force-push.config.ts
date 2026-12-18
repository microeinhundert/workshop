import { defineConfig, GIT_SAFETY } from '@microeinhundert/harness-kit';

/**
 * Git commands the agent cannot take back are denied: a forced push, `reset --hard`, `clean`, a commit or push around
 * the git hooks, and the merge of a pull request. A push to `main` or a release branch asks first.
 */
export default defineConfig({
  permissions: {
    ask: ['Bash(git push origin main*)', 'Bash(git push origin release/*)'],
    deny: [...GIT_SAFETY],
  },
  policies: [],
});
