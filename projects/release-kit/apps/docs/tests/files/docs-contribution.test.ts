import { contributionSuite } from '@microeinhundert/docs/testing';

// The shell's checks of a docs contribution, run against this project's docs source and built sub-site (`dist/pages`).
contributionSuite({
  expectedUrls: [
    '/docs',
    '/docs/getting-started',
    '/docs/getting-started/first-release',
    '/docs/targets/npm',
    '/docs/operate/approve-and-reject',
    '/docs/concepts/lanes',
    '/docs/configuration',
    '/docs/command-line',
    '/docs/troubleshooting',
    '/docs/reference/cli',
    '/docs/reference/configuration',
  ],
  minimumPages: 22,
});
