import { contributionSuite } from '@microeinhundert/docs/tests/suites/contribution-suite.ts';

// The shell's checks of a docs contribution, run against this project's docs source and built sub-site (`dist/pages`).
contributionSuite({
  expectedUrls: ['/docs', '/docs/getting-started', '/docs/built-in-checks', '/docs/extending', '/docs/command-line', '/docs/harness-kit', '/docs/reference/cli', '/docs/reference/configuration', '/docs/reference/checks'],
  minimumPages: 10,
});
