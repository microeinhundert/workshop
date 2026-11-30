import { assert, describe, it } from '@effect/vitest';

import { matchesAnyGlob, matchesGlob } from '#src/shared/model/glob-match.ts';

describe('matchesGlob', () => {
  it.each([
    {
      case: '`*` matches within one segment',
      glob: 'apps/*',
      path: 'apps/site',
      want: true,
    },
    {
      case: '`*` does not cross a slash',
      glob: 'apps/*',
      path: 'apps/site/index.ts',
      want: false,
    },
    {
      case: '`**` crosses slashes',
      glob: 'apps/**',
      path: 'apps/site/src/index.ts',
      want: true,
    },
    {
      case: '`**/` matches no folder too',
      glob: '**/*.ts',
      path: 'index.ts',
      want: true,
    },
    {
      case: '`?` matches one character',
      glob: 'release/v?',
      path: 'release/v2',
      want: true,
    },
    {
      case: 'braces list alternatives',
      glob: '*.{ts,tsx}',
      path: 'view.tsx',
      want: true,
    },
    {
      case: 'regular expression characters match themselves',
      glob: 'a+b.(c)',
      path: 'a+b.(c)',
      want: true,
    },
    {
      case: 'a dot is no wildcard',
      glob: 'a.b',
      path: 'axb',
      want: false,
    },
    {
      case: 'the whole path must match',
      glob: 'main',
      path: 'main-2',
      want: false,
    },
  ])('$case', ({ glob, path, want }) => {
    assert.strictEqual(matchesGlob(glob)(path), want);
  });

  it('matchesAnyGlob matches when one glob of the list does', () => {
    assert.isTrue(matchesAnyGlob(['docs/**', 'apps/**'])('apps/site/a.ts'));
    assert.isFalse(matchesAnyGlob(['docs/**', 'apps/**'])('packages/a.ts'));
  });
});
