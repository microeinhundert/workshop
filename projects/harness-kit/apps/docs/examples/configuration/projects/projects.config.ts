import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [],
  projects: {
    source: {
      catalog: {
        groups: {
          storefront: {
            tracker: {
              projects: ['SHOP'],
            },
          },
        },
        kinds: {
          service: {
            deploy_branches: ['release/*'],
            gates: ['bin/test', 'bin/lint'],
            stack: 'python',
          },
        },
        projects: [
          {
            group: 'storefront',
            kind: 'service',
            name: 'shop',
          },
        ],
      },
    },
  },
  stacks: [
    {
      detect: [
        {
          file: 'pyproject.toml',
        },
      ],
      name: 'python',
    },
    {
      detect: [
        {
          file: 'package.json',
        },
      ],
      name: 'node',
    },
  ],
});
