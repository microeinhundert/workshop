import { assert, describe, it } from '@effect/vitest';

import { matchesAnyGlob } from '#src/shared/lib/glob-match.ts';

describe('Matching a path against globs', () => {
  it('matches a literal path exactly', () => {
    const matches = matchesAnyGlob(['harness.config.ts']);

    assert.isTrue(matches('harness.config.ts'));
    assert.isFalse(matches('src/harness.config.ts'));
  });

  it('lets `**` span any number of segments, none included, and see dotfiles', () => {
    const matches = matchesAnyGlob(['packages/kit/data/**', 'a/**/c.ts']);

    assert.isTrue(matches('packages/kit/data/deep/er/.hidden.json'));
    assert.isTrue(matches('a/c.ts'));
    assert.isTrue(matches('a/b/.b/c.ts'));
    assert.isFalse(matches('packages/kit/database.ts'));
  });

  it('keeps `*` inside one segment and sees dotfiles', () => {
    const matches = matchesAnyGlob(['.github/workflows/*.yml']);

    assert.isTrue(matches('.github/workflows/ci.yml'));
    assert.isFalse(matches('.github/workflows/nested/ci.yml'));
  });

  it('matches nothing without globs', () => {
    assert.isFalse(matchesAnyGlob([])('anything'));
  });
});
