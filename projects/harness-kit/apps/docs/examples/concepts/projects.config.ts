import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * A project catalog for every repository of a team, kept in the central configuration: each repository is listed by the
 * name of its `origin` remote, in a group (whose tracker project it shares) and of a kind (whose stack, deploy branches
 * and gates it takes). Its stacks replace the default ones, as a list that keeps its order: `python`, detected first,
 * then `node`.
 */
export default defineConfig({
  policies: [],
  projects: {
    source: {
      catalog: {
        groups: {
          payments: {
            tracker: {
              projects: ['PAY'],
            },
          },
        },
        kinds: {
          service: {
            deploy_branches: ['release/*'],
            gates: [
              {
                exclusive: true,
                name: 'test',
                run: 'bin/test',
                timeout: 1800,
              },
              'bin/lint',
            ],
            stack: 'node',
          },
        },
        projects: [
          {
            group: 'payments',
            kind: 'service',
            name: 'checkout-api',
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
