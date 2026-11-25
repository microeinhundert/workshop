// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { type ComponentView, renderScoped } from '@studio/test-kit/component-views.ts';
import { Effect } from 'effect';
import { createElement } from 'remix/component';

import { closingMotion } from '#src/lib/closing-motion.tsx';

/**
 * A disclosure with the closing motion, open or closed, whose sheet holds a button.
 */
const renderDisclosure = (open: boolean) => {
  return renderScoped(
    createElement(
      'details',
      {
        id: 'details',
        mix: closingMotion(),
        open,
      },
      createElement(
        'summary',
        {
          id: 'summary',
        },
        'Details',
      ),
      createElement(
        'div',
        {
          id: 'sheet',
        },
        createElement(
          'button',
          {
            id: 'inside',
            type: 'button',
          },
          'Inside',
        ),
      ),
    ),
  );
};

/**
 * Clicks the element with the given id and answers whether the click's default action was prevented.
 */
const click = (view: ComponentView, id: string) => {
  const event = new MouseEvent('click', {
    bubbles: true,
    cancelable: true,
  });

  view.$(`#${id}`)?.dispatchEvent(event);

  return event.defaultPrevented;
};

/**
 * Whether the disclosure is open, and whether it is closing.
 */
const state = (view: ComponentView) => {
  const details = view.$('#details');

  return [details?.hasAttribute('open') === true, details?.dataset.closing !== undefined];
};

describe('Closing motion', () => {
  it.effect('closes an open disclosure itself when its summary is clicked, at once where no motion runs', () => {
    return Effect.gen(function* () {
      const view = yield* renderDisclosure(true);

      const prevented = click(view, 'summary');

      assert.deepStrictEqual([prevented, ...state(view)], [true, false, false]);
    });
  });

  it.effect('leaves opening a closed disclosure to the browser', () => {
    return Effect.gen(function* () {
      const view = yield* renderDisclosure(false);

      assert.isFalse(click(view, 'summary'));
    });
  });

  it.effect('leaves clicks inside the content alone', () => {
    return Effect.gen(function* () {
      const view = yield* renderDisclosure(true);

      const prevented = click(view, 'inside');

      assert.deepStrictEqual([prevented, ...state(view)], [false, true, false]);
    });
  });

  it.effect('brings a closing disclosure back when its summary is clicked again', () => {
    return Effect.gen(function* () {
      const view = yield* renderDisclosure(true);
      view.$('#details')?.toggleAttribute('data-closing', true);

      const prevented = click(view, 'summary');

      assert.deepStrictEqual([prevented, ...state(view)], [true, true, false]);
    });
  });
});
