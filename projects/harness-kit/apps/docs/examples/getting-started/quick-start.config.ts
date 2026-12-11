import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * A team's first configuration: generated docs kept from the agent's edits, work committed and pushed before it stops,
 * and every edited TypeScript file formatted with Prettier.
 */
export default defineConfig({
  policies: [
    {
      id: 'generated-docs',
      options: {
        mirrors: [
          {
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
    {
      id: 'format',
      options: {
        formatters: [
          {
            glob: '**/*.ts',
            preset: 'prettier',
          },
        ],
      },
      use: 'format-on-edit',
    },
  ],
});
