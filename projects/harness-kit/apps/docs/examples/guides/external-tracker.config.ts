import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * An issue tracker of the team's own, reached through an executable of the protocol beside the configuration.
 */
export default defineConfig({
  adapters: {
    tracker: {
      executable: './adapters/tracker',
      timeoutMillis: 5000,
    },
  },
  policies: [],
});
