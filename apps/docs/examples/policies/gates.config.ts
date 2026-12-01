import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Gates for every repository of the team: a project's kind brings `test` and `lint`, and a repository whose
 * `package.json` has a `check:translations` script also gets that gate.
 */
export default defineConfig({
  gates: {
    derived: [
      {
        gate: {
          name: 'translations',
          run: 'npm run check:translations',
        },
        when: {
          file: 'package.json',
          path: ['scripts', 'check:translations'],
        },
      },
    ],
  },
  policies: [],
  projects: {
    source: {
      catalog: {
        groups: {
          web: {},
        },
        kinds: {
          app: {
            gates: [
              {
                exclusive: true,
                name: 'test',
                run: 'npm test',
                timeout: 1800,
              },
              'npm run lint',
            ],
            stack: 'node',
          },
        },
        projects: [
          {
            group: 'web',
            kind: 'app',
            name: 'storefront',
          },
        ],
      },
    },
  },
});
