import { defineConfig } from '@microeinhundert/harness-kit';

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
            name: 'shop',
          },
        ],
      },
    },
  },
});
