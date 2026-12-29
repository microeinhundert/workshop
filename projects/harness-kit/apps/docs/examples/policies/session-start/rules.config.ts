import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [
    {
      id: 'rules',
      options: {
        sources: [
          {
            from: './team-rules',
            scope: 'always',
          },
          {
            from: './team-rules/stacks/{stack}',
            into: '{stack}',
            scope: 'stack',
          },
        ],
      },
      use: 'rules',
    },
  ],
});
