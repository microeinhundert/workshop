import { describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';

import { readableRoot } from '#src/features/claude/model/file-access.ts';

/**
 * The readable folder of a path, for a checkout and a scratch folder inside it.
 */
const rootOf = readableRoot({
  checkout: '/work/repo',
  scratch: '/work/repo/browser-tests/generated-specs',
});

describe('File access', () => {
  it.each([
    {
      name: 'a file of the checkout',
      path: '/work/repo/site/README.md',
      root: '/work/repo',
    },
    {
      name: 'the checkout itself',
      path: '/work/repo',
      root: '/work/repo',
    },
    {
      name: 'a file of the scratch folder inside the checkout',
      path: '/work/repo/browser-tests/generated-specs/case.1.spec.ts',
      root: '/work/repo/browser-tests/generated-specs',
    },
  ])('reads $name in its folder', ({ path, root }) => {
    assertSome(rootOf(path), root);
  });

  it.each([
    {
      name: 'a file outside both folders',
      path: '/Users/someone/.ssh/id_ed25519',
    },
    {
      name: 'a path that walks up out of the checkout',
      path: '/work/repo/../secrets.txt',
    },
    {
      name: 'a folder next to the checkout under a longer name',
      path: '/work/repo-other/file.txt',
    },
    {
      name: 'a relative path',
      path: 'site/README.md',
    },
  ])('refuses $name', ({ path }) => {
    assertNone(rootOf(path));
  });

  it('reads a file of a scratch folder outside the checkout', () => {
    assertSome(
      readableRoot({
        checkout: '/work/repo',
        scratch: '/tmp/plan',
      })('/tmp/plan/pull-request.diff'),
      '/tmp/plan',
    );
  });
});
