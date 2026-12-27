import { assert, describe, it } from '@effect/vitest';

import { markFavicon } from '#src/shared/model/mark-favicon.ts';

describe('markFavicon', () => {
  const favicon = markFavicon({
    accent: '#0a7166',
    accentOnDark: '#5ad8c3',
    paths: ['M0 0h24', 'm1 1 2 2'],
    strokeWidth: 2.25,
  });

  it('draws the mark’s strokes in the accent, lighter in a dark browser', () => {
    assert.include(favicon, '<path d="M0 0h24"/><path d="m1 1 2 2"/>');
    assert.include(favicon, 'stroke="#0a7166"');
    assert.include(favicon, 'stroke-width="2.25"');
    assert.include(favicon, 'prefers-color-scheme: dark');
    assert.include(favicon, 'stroke: #5ad8c3;');
  });
});
