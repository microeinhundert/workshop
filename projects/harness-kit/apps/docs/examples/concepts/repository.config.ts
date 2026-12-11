import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * A repository's configuration that extends the central one: it keeps every Policy of it, tightens two of them (one
 * more generated folder, and a `work-saved` that fails closed), and adds a stop check of its own.
 */
export default defineConfig({
  extend: './central.config.ts',
  policies: [
    {
      id: 'generated-docs',
      options: {
        mirrors: [
          {
            hint: 'Edit {source} and run npm run docs:sync.',
            path: 'docs/generated',
          },
          {
            path: 'src/api/generated',
          },
        ],
      },
      use: 'generated-paths',
    },
    {
      failMode: 'closed',
      id: 'work-saved',
      use: 'work-saved',
    },
    {
      id: 'lint',
      options: {
        run: 'npm run lint',
        whenChanged: ['src/**'],
      },
      use: 'stop-command',
    },
  ],
});
