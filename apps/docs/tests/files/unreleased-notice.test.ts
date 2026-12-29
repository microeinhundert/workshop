import { assert, describe, it } from '@effect/vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import type { CoveredRelease } from '#src/shared/model/covered-release.ts';
import { UnreleasedNotice } from '#src/shared/ui/unreleased-notice.tsx';

/**
 * The markup of the notice for a release.
 */
const noticeFor = (release: CoveredRelease | undefined) => {
  return renderToStaticMarkup(
    createElement(UnreleasedNotice, {
      release,
    }),
  );
};

describe('The notice of a package without a release', () => {
  it('stands only where the docs cover a package npm has no version of', () => {
    const unreleased = noticeFor({
      package: '@acme/widgets',
      version: '0.0.0',
    });

    const released = noticeFor({
      package: '@acme/widgets',
      version: '1.4.2',
    });

    assert.include(unreleased, 'Not on npm yet');
    assert.include(unreleased, '@acme/widgets');
    assert.strictEqual(released, '');
    assert.strictEqual(noticeFor(undefined), '');
  });
});
