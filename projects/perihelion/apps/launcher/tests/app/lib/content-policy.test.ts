import { assert, describe, it } from '@effect/vitest';

import { contentPolicy } from '#src/app/lib/content-policy.ts';

describe('contentPolicy', () => {
  it('lets the page run its own files and the scripts with its nonce, and nothing else', () => {
    const policy = contentPolicy('a-nonce');

    assert.include(policy, "default-src 'none'");
    assert.include(policy, "script-src 'self' 'nonce-a-nonce'");
    assert.include(policy, "font-src 'self'");
    assert.notMatch(policy, /unsafe|\*|https?:/u);
  });
});
