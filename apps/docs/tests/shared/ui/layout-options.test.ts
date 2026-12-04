import { assert, describe, it } from '@effect/vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import { LAYOUT_OPTIONS, NAV_TITLE } from '#src/shared/ui/layout-options.ts';

describe('LAYOUT_OPTIONS', () => {
  it('names the project in the navigation bar beside its logo mark, as its contribution gives them, and links no repository, which is private', () => {
    const title = renderToStaticMarkup(NAV_TITLE);

    assert.include(title, 'Fixture');
    assert.include(title, 'data-fixture-mark');
    assert.strictEqual(LAYOUT_OPTIONS.nav?.title, NAV_TITLE);
    assert.isUndefined(LAYOUT_OPTIONS.githubUrl);
  });
});
