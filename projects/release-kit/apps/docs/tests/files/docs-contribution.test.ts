import { contributionSuite } from '@microeinhundert/docs/tests/suites/contribution-suite.ts';

// The shell's checks of a docs contribution, run against this project's docs source and built sub-site (`dist/pages`).
contributionSuite({
  expectedUrls: ['/docs', '/docs/getting-started/first-release', '/docs/troubleshooting', '/docs/reference/cli', '/docs/reference/configuration'],
  minimumPages: 15,
});
