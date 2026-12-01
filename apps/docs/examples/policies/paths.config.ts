import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The four path Policies: lockfiles changed only by the package manager, a generated docs mirror edited at its source,
 * changes kept to the folders a repository's code lives in, and migrations named with a current timestamp.
 */
export default defineConfig({
  policies: [
    {
      id: 'lockfiles',
      options: {
        hint: 'Change package.json and run npm install, which rewrites the lockfile.',
        paths: ['**/package-lock.json'],
      },
      use: 'protected-paths',
    },
    {
      id: 'generated-docs',
      options: {
        mirrors: [
          {
            hint: 'Edit {source} and run npm run docs:sync.',
            path: 'docs/generated',
            stamp: '.generated',
          },
        ],
      },
      use: 'generated-paths',
    },
    {
      id: 'allowed-paths',
      options: {
        allowOnly: ['src/**', 'tests/**', 'docs/**', 'db/**', '*.md', '*.txt', 'package.json', 'package-lock.json'],
        hint: 'Code goes below src/ and tests/, prose below docs/.',
      },
      use: 'allowed-paths',
    },
    {
      id: 'migrations',
      options: {
        glob: 'db/migrate/*.rb',
        hint: 'Generate it with bin/rails generate migration <name>.',
        nameRegex: '^(\\d{14})_',
      },
      use: 'new-file',
    },
  ],
});
