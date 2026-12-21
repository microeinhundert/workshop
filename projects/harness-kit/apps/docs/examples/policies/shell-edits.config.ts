import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * A note to the agent after a Bash call that changed tracked files through a script or a stream editor, with the
 * default editors and `codemod` beside them.
 */
export default defineConfig({
  policies: [
    {
      id: 'shell-edits',
      options: {
        editors: ['python3', 'node', 'sed', 'perl', 'codemod'],
      },
      use: 'shell-edits',
    },
  ],
});
