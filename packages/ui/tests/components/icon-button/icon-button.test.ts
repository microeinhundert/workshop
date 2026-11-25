// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { renderForTest } from '@studio/test-kit/component-views.ts';
import { createElement } from 'remix/component';

import { IconButton, IconButtonLink } from '#src/components/icon-button/icon-button.tsx';

describe('Icon button', () => {
  it('names a button by its label for screen readers and as its tooltip', () => {
    const view = renderForTest(
      createElement(IconButton, {
        disabled: true,
        id: 'refresh',
        label: 'Refresh status',
        type: 'button',
      }),
    );

    const button = view.$('button#refresh');
    assert.strictEqual(button?.getAttribute('aria-label'), 'Refresh status');
    assert.strictEqual(button?.getAttribute('title'), 'Refresh status');
    assert.isTrue(button?.hasAttribute('disabled'));
  });

  it('names a link by its label and keeps its destination', () => {
    const view = renderForTest(
      createElement(IconButtonLink, {
        href: '/groups',
        label: 'Back',
      }),
    );

    const link = view.$('a');
    assert.strictEqual(link?.getAttribute('aria-label'), 'Back');
    assert.strictEqual(link?.getAttribute('href'), '/groups');
  });
});
