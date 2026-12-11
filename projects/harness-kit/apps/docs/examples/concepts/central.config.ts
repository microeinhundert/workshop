import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * A central configuration every repository of a team extends: every edit of the generated docs is refused, and work is
 * committed and pushed before an agent stops.
 */
export default defineConfig({
  policies: [
    {
      id: 'generated-docs',
      options: {
        mirrors: [
          {
            hint: 'Edit {source} and run npm run docs:sync.',
            path: 'docs/generated',
          },
        ],
      },
      use: 'generated-paths',
    },
    {
      id: 'work-saved',
      use: 'work-saved',
    },
  ],
});
