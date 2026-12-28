import { assert, describe, it } from '@effect/vitest';

import { isPathMatched } from '#src/features/agents/lib/path-placeholders.ts';

describe('Path placeholders', () => {
  it.each([
    {
      path: 'docs/tests.md',
      written: 'docs/<topic>.md',
    },
    {
      path: 'projects/kit/AGENTS.md',
      written: 'projects/*/AGENTS.md',
    },
    {
      path: 'projects/kit/docs/agents/gates.md',
      written: 'projects/<project>/docs/**',
    },
    {
      path: 'docs/tests.md',
      written: 'docs/tests.md',
    },
  ])('fills $written with $path', ({ path, written }) => {
    assert.isTrue(isPathMatched(written, path));
  });

  it.each([
    {
      path: 'docs/agents/tests.md',
      written: 'docs/<topic>.md',
    },
    {
      path: 'docs/.md',
      written: 'docs/<topic>.md',
    },
    {
      path: 'docs/tests.md',
      written: 'docs/*.txt',
    },
    {
      path: 'projects/kit/AGENTS.md',
      written: 'projects/<project>/docs/**',
    },
    {
      path: 'docs/test.md',
      written: 'docs/tests.md',
    },
  ])('does not fill $written with $path', ({ path, written }) => {
    assert.isFalse(isPathMatched(written, path));
  });
});
