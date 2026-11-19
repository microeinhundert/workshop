// @vitest-environment happy-dom
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { createElement, type Handle } from 'remix/component';
import { render } from 'remix/component/test';
import { expect } from 'vite-plus/test';

import { useLoadFailure } from '@/shared/ui/load-failure';

/**
 * An image that falls back to text once it fails to load.
 */
const ImageProbe = (handle: Handle) => {
  const { failed, markFailed } = useLoadFailure(handle);

  return () => {
    if (failed()) {
      return createElement('span', {}, 'Unavailable');
    }

    return createElement('img', { alt: 'Preview', mix: markFailed, src: '/preview.png' });
  };
};

describe('Load failures', () => {
  it('renders the element until it fails to load', () => {
    const view = render(createElement(ImageProbe, {}));
    expect([view.$('img') === null, view.$('span')]).toStrictEqual([false, null]);
    view.cleanup();
  });

  it.effect('renders the fallback once the element fires an error event', () => {
    return Effect.gen(function* () {
      const view = render(createElement(ImageProbe, {}));

      yield* Effect.promise(() => {
        return view.act(() => {
          view.$('img')?.dispatchEvent(new Event('error'));
        });
      });

      expect([view.$('img'), view.$('span')?.textContent]).toStrictEqual([null, 'Unavailable']);
      view.cleanup();
    });
  });
});
