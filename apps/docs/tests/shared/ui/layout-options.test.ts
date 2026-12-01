import { assert, describe, it } from '@effect/vitest';

import { LAYOUT_OPTIONS } from '#src/shared/ui/layout-options.ts';

describe('LAYOUT_OPTIONS', () => {
  it('names the kit in the navigation bar and links the repository it lives in', () => {
    assert.strictEqual(LAYOUT_OPTIONS.nav?.title, 'harness-kit');
    assert.strictEqual(LAYOUT_OPTIONS.githubUrl, 'https://github.com/microeinhundert/flux-person-compose-studio');
  });
});
