import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * An external Policy: the executable `adapters/no-force-push` decides every Bash call over the kit's protocol.
 */
export default defineConfig({
  adapters: {
    'no-force-push': {
      executable: './adapters/no-force-push',
      timeoutMillis: 5000,
    },
  },
  policies: [
    {
      id: 'no-force-push',
      options: {
        adapter: 'no-force-push',
        events: ['PreToolUse'],
        tools: ['Bash'],
      },
      use: 'external',
    },
  ],
});
