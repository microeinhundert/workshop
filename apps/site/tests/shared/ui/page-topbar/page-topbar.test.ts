// @vitest-environment happy-dom
import { assert, describe, it, onTestFinished } from '@effect/vitest';
import { createElement } from 'remix/component';
import { render } from 'remix/component/test';

import { PageTopbar } from '#src/shared/ui/page-topbar/page-topbar.tsx';

import styles from '#src/shared/ui/page-topbar/page-topbar.module.css';

/**
 * Renders the head of a page titled "Connection", opaque or not, removed when the test finishes.
 */
const renderTopbar = (opaque: boolean) => {
  const view = render(
    createElement(PageTopbar, {
      facts: 'Keep creating in chat.',
      opaque,
      title: 'Connection',
    }),
  );

  onTestFinished(view.cleanup);

  return view;
};

describe('Page topbar', () => {
  it('shows the title and the facts of the page', () => {
    const view = renderTopbar(false);

    assert.deepStrictEqual([view.$('header h1')?.textContent, view.$('header p')?.textContent], ['Connection', 'Keep creating in chat.']);
  });

  it('lies on the scrim over a page of images', () => {
    assert.isFalse(renderTopbar(false).$('header')?.classList.contains(styles.opaque));
  });

  it('hides the content beneath the head of a page of text', () => {
    assert.isTrue(renderTopbar(true).$('header')?.classList.contains(styles.opaque));
  });
});
