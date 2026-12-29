import { contributionSuite } from '@microeinhundert/docs/testing';

// The shell's checks of a docs contribution, run against this project's docs source and built sub-site (`dist/pages`).
contributionSuite({
  expectedUrls: [
    '/docs',
    '/docs/getting-started',
    '/docs/ci',
    '/docs/built-in-checks',
    '/docs/built-in-checks/workspaces',
    '/docs/extending',
    '/docs/command-line',
    '/docs/troubleshooting',
    '/docs/reference/cli',
    '/docs/reference/configuration',
    '/docs/reference/checks',
  ],
  minimumPages: 17,
});
