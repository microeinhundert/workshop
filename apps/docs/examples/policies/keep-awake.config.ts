import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The machine kept awake while the agent works on a turn, with the command the kit picks for the platform.
 */
export default defineConfig({
  policies: [
    {
      id: 'keep-awake',
      use: 'keep-awake',
    },
  ],
});
