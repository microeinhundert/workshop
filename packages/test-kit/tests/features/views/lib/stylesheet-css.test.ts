// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';

import { stylesheetCss } from '#src/features/views/lib/stylesheet-css.ts';

describe('Stylesheet CSS', () => {
  it('reads the rules of the stylesheets of the test document, one per line', () => {
    document.head.insertAdjacentHTML('beforeend', '<style id="sweep-rules">.sweep { pointer-events: none; } .still { animation: none; }</style>');

    const css = stylesheetCss();

    document.querySelector('#sweep-rules')?.remove();

    assert.include(css, '.sweep { pointer-events: none; }');
    assert.include(css, '.still { animation: none; }');
  });
});
