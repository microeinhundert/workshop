import { defineConfig } from '@microeinhundert/workspace-checks';

export default defineConfig({
  checks: [
    {
      hint: '{fix} Ask in #platform before listing {subject} in {config}.',
      id: 'mention',
      ruleDoc: 'docs/monorepo.md',
      use: 'mention',
    },
    { id: 'retired-name', use: 'retired-name' },
  ],
  extend: './central/workspace-checks.config.json',
  names: {
    consumptionPoints: [
      {
        file: 'package-lock.json',
        projects: ['billing'],
        reason: 'The lockfile lists every workspace by name.',
      },
      {
        file: '.github/workflows/billing/',
        projects: ['billing'],
        reason: "The project's own workflows.",
      },
    ],
    retired: [
      {
        allowedIn: ['CHANGELOG.md'],
        name: 'payments-legacy',
      },
    ],
  },
});
