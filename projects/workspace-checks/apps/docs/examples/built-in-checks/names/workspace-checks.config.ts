import { defineConfig } from '@microeinhundert/workspace-checks';

export default defineConfig({
  checks: [
    { id: 'mention', use: 'mention' },
    { id: 'retired-name', use: 'retired-name' },
    { id: 'repository-name', use: 'repository-name' },
  ],
  names: {
    consumptionPoints: [
      {
        file: '.github/workflows/billing.yml',
        projects: ['billing'],
        reason: "It is the project's own workflow.",
      },
    ],
    repository: {
      name: 'acme-shop',
      places: [
        {
          file: 'README.md',
          reason: 'It introduces the repository.',
        },
      ],
    },
    retired: [
      {
        allowedIn: ['CHANGELOG.md'],
        name: 'paygate',
      },
    ],
  },
});
