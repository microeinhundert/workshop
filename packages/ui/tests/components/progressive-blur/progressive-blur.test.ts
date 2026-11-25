// @vitest-environment happy-dom
import { assert, describe, it, onTestFinished } from '@effect/vitest';
import { createElement, type RemixElement } from 'remix/component';
import { render } from 'remix/component/test';

import { ProgressiveBlur } from '#src/components/progressive-blur/progressive-blur.tsx';

/**
 * Renders a progressive blur and answers its element, removed when the test finishes.
 */
const rendered = (blur: RemixElement) => {
  const view = render(blur);

  onTestFinished(view.cleanup);

  return view.$('div');
};

describe('Progressive blur', () => {
  it('is strongest at the top in the soft tone unless told otherwise', () => {
    const blur = rendered(createElement(ProgressiveBlur, {}));

    assert.deepStrictEqual([blur?.dataset.edge, blur?.dataset.tone], ['top', 'soft']);
  });

  it('takes the edge and tone it is given', () => {
    const blur = rendered(
      createElement(ProgressiveBlur, {
        edge: 'bottom',
        tone: 'dense',
      }),
    );

    assert.deepStrictEqual([blur?.dataset.edge, blur?.dataset.tone], ['bottom', 'dense']);
  });

  it('is hidden from assistive technology and keeps the class that places it', () => {
    const blur = rendered(
      createElement(ProgressiveBlur, {
        class: 'placed',
      }),
    );

    assert.strictEqual(blur?.getAttribute('aria-hidden'), 'true');
    assert.isTrue(blur?.classList.contains('placed'));
  });
});
