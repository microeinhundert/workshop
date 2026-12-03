import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { FAVICON_SVG, MARK_PATHS } from '#src/shared/model/brand.ts';

describe('FAVICON_SVG', () => {
  it('draws the mark’s strokes in one colour, lighter in a dark browser', () => {
    Array.forEach(MARK_PATHS, (path) => {
      assert.include(FAVICON_SVG, `d="${path}"`);
    });
    assert.include(FAVICON_SVG, 'stroke="#0a7166"');
    assert.include(FAVICON_SVG, 'prefers-color-scheme: dark');
  });
});
