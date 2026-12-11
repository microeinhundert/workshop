import { contributionSuite } from '@microeinhundert/docs/tests/suites/contribution-suite.ts';

// The shell's checks of a docs contribution, run against this project's docs source and built sub-site (`dist/pages`).
contributionSuite({
  expectedUrls: ['/docs', '/docs/policies', '/docs/reference/cli', '/docs/reference/configuration', '/docs/reference/protocol', '/docs/reference/policies', '/docs/reference/policies/generated-paths', '/docs/reference/presets'],
  minimumPages: 40,
});
