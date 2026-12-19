import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * An agent in a linked worktree refused any command that would run in the main checkout, with the fix that aims it at
 * the worktree.
 */
export default defineConfig({
  policies: [
    {
      id: 'main-checkout-commands',
      use: 'main-checkout-commands',
    },
  ],
});
