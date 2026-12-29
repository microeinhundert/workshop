import { defineConfig } from '@microeinhundert/workspace-checks';

export default defineConfig({
  checks: [
    {
      hint: '{fix} Moved pages are listed in docs/moved.md.',
      id: 'links',
      options: {
        skip: ['CHANGELOG.md'],
      },
      ruleDoc: 'docs/writing.md',
      use: 'broken-link',
    },
  ],
});
