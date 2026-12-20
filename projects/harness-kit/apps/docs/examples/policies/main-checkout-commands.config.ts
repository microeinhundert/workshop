import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * An agent in a linked worktree refused any command that would run in the main checkout, with the fix that aims it at
 * the worktree, and any command whose folder the Policy cannot follow, with a fix that writes the folder out.
 */
export default defineConfig({
  policies: [
    {
      id: 'main-checkout-commands',
      options: {
        unknown: 'refuse',
      },
      use: 'main-checkout-commands',
    },
  ],
});
