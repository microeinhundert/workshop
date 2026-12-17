import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * A Bash call the path Policies cannot read goes to Claude Code's own permission rules instead of a prompt, and every
 * such call, with every call a Policy refused, is written to a log in the repository.
 */
export default defineConfig({
  policies: [
    {
      id: 'protected-paths',
      options: {
        paths: ['.env', 'secrets/**'],
      },
      use: 'protected-paths',
    },
  ],
  unresolvedCommands: {
    log: {
      file: '.harness/unresolved-commands.jsonl',
    },
    mode: 'allow',
  },
});
