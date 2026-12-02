import { assert, describe, it } from '@effect/vitest';

import { LAYOUT_OPTIONS } from '#src/shared/ui/layout-options.ts';

describe('LAYOUT_OPTIONS', () => {
  it("names the project in the navigation bar and links the repository it lives in, as its contribution's profile gives them", () => {
    assert.strictEqual(LAYOUT_OPTIONS.nav?.title, 'Fixture');
    assert.strictEqual(LAYOUT_OPTIONS.githubUrl, 'https://example.com/fixture');
  });
});
