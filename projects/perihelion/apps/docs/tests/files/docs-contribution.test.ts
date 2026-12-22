import { contributionSuite } from '@microeinhundert/docs/testing';

// The shell's checks of a docs contribution, run against this project's docs source and built sub-site (`dist/pages`).
contributionSuite({
  expectedUrls: ['/docs', '/docs/getting-started', '/docs/lights/heads', '/docs/visuals/screens', '/docs/remote-control/requests', '/docs/reference/set-fixtures', '/docs/reference/command-line'],
  minimumPages: 30,
});
