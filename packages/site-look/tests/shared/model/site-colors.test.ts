import { assert, describe, it } from '@effect/vitest';
import { Array, Number } from 'effect';

import { contrastRatio } from '#src/shared/lib/contrast.ts';
import { SITE_COLORS, siteColorStyles } from '#src/shared/model/site-colors.ts';

/**
 * Both schemes.
 */
const SCHEMES = [
  {
    ...SITE_COLORS.light,
    scheme: 'light',
  },
  {
    ...SITE_COLORS.dark,
    scheme: 'dark',
  },
];

describe('The colours of the site', () => {
  it.each(SCHEMES)('can be read in the $scheme scheme, also on the ground of what is chosen', ({ accent, ink, muted, paper, tint }) => {
    const contrasts = Array.cartesianWith([ink, muted, accent], [paper, tint], contrastRatio);

    assert.isAtLeast(Array.reduce(contrasts, 21, Number.min), 4.5);
  });

  it.each(SCHEMES)('show in the $scheme scheme where something to type in or to press ends', ({ edge, paper, tint }) => {
    assert.isAtLeast(contrastRatio(edge, paper), 3);
    assert.isAtLeast(contrastRatio(edge, tint), 3);
  });

  it('are a stylesheet, light, and dark where the reader’s system is', () => {
    assert.match(siteColorStyles, /^:root \{ color-scheme: light dark; .*--paper: #f7f6f2;.*\} @media \(prefers-color-scheme: dark\) \{ :root \{ .*--paper: #111215;.*\} \}$/u);
  });
});
