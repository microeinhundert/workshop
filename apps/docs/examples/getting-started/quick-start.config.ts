import { defineConfig, GIT_CONVENTIONS } from '@microeinhundert/harness-kit';

/**
 * A team's first configuration: the git conventions preset, kubectl kept read-only by a command preset, and every
 * edited TypeScript file formatted with Prettier.
 */
export default defineConfig({
  policies: [
    ...GIT_CONVENTIONS,
    {
      id: 'kubectl',
      options: {
        preset: 'kubectl',
        production: ['^prod-'],
      },
      use: 'command-policy',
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
