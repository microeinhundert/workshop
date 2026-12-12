import { assert, describe, inject, it } from '@effect/vitest';

describe('Bundle freshness', () => {
  it('runs on a bundle built from the sources as they are', () => {
    // The global setup builds a missing or stale `dist/` and hands over what is still wrong with it, which names the
    // first source that changed: only a run with `RELEASE_KIT_TEST_NO_BUILD` set can reach a stale one.
    assert.strictEqual(inject('staleBundle'), '');
  });
});
