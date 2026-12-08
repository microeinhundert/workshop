import { assert, describe, it } from '@effect/vitest';

import { releaseTagPattern } from '#src/features/check/model/release-tag-pattern.ts';
import type { Target } from '#src/features/config/model/release-config.ts';

describe('Release tag pattern', () => {
  it.each<{
    readonly pattern: string;
    readonly target: Target;
  }>([
    {
      pattern: 'widgets@*',
      target: {
        kind: 'npm',
        tag: 'widgets@{version}',
        workspace: '@acme/widgets',
      },
    },
    {
      pattern: 'v*',
      target: {
        kind: 'pages',
        outputDirectory: 'dist',
        tag: 'v{version}',
        workspace: '@acme/docs',
      },
    },
    {
      pattern: '@acme/widgets@*',
      target: {
        kind: 'npm',
        workspace: '@acme/widgets',
      },
    },
  ])('matches every release tag of a target with the pattern $pattern', ({ pattern, target }) => {
    assert.strictEqual(releaseTagPattern(target), pattern);
  });
});
