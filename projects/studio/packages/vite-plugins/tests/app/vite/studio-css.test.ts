import { assert, describe, it } from '@effect/vitest';

import { STUDIO_CSS } from '#src/app/vite/studio-css.ts';

describe('Studio CSS', () => {
  it('scopes a class name as its local name and a six-digit hash', () => {
    assert.deepStrictEqual(STUDIO_CSS, {
      modules: {
        generateScopedName: '[local]_[hash:6]',
      },
    });
  });
});
