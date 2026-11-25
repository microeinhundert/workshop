// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { type ComponentView, renderScoped } from '@studio/test-kit/component-views.ts';
import { Effect } from 'effect';
import { createElement } from 'remix/component';

import { dragToClose } from '#src/lib/drag-to-close.tsx';

/**
 * An open disclosure whose sheet carries a grab handle.
 */
const renderSheet = () => {
  return renderScoped(
    createElement(
      'details',
      {
        id: 'details',
        open: true,
      },
      createElement('summary', {}, 'Details'),
      createElement(
        'div',
        {
          id: 'sheet',
        },
        createElement('span', {
          id: 'handle',
          mix: dragToClose(),
        }),
      ),
    ),
  );
};

/**
 * Sends a pointer event of the given type to the handle, at the given height on the screen.
 */
const point = (view: ComponentView, type: string, clientY: number) => {
  view.$('#handle')?.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      clientY,
      pointerId: 1,
    }),
  );
};

/**
 * Whether the disclosure is open.
 */
const isOpen = (view: ComponentView) => {
  return view.$('#details')?.hasAttribute('open') === true;
};

/**
 * How far the sheet is drawn dragged down.
 */
const drag = (view: ComponentView) => {
  return view.$('#sheet')?.style.getPropertyValue('--sheet-drag');
};

describe('Drag to close', () => {
  it.effect('moves the sheet with the pointer while its handle is dragged down', () => {
    return Effect.gen(function* () {
      const view = yield* renderSheet();

      point(view, 'pointerdown', 100);
      point(view, 'pointermove', 140);

      assert.deepStrictEqual([drag(view), view.$('#sheet')?.dataset.dragging !== undefined], ['40px', true]);
    });
  });

  it.effect('closes the disclosure once the handle is let go far enough down', () => {
    return Effect.gen(function* () {
      const view = yield* renderSheet();

      point(view, 'pointerdown', 100);
      point(view, 'pointerup', 260);

      assert.isFalse(isOpen(view));
    });
  });

  it.effect('springs the sheet back and keeps the disclosure open when the handle is let go early', () => {
    return Effect.gen(function* () {
      const view = yield* renderSheet();

      point(view, 'pointerdown', 100);
      point(view, 'pointermove', 150);
      point(view, 'pointerup', 150);

      assert.deepStrictEqual([isOpen(view), drag(view), view.$('#sheet')?.dataset.dragging !== undefined], [true, '0px', false]);
    });
  });

  it.effect('leaves the sheet in place when the handle is dragged up', () => {
    return Effect.gen(function* () {
      const view = yield* renderSheet();

      point(view, 'pointerdown', 100);
      point(view, 'pointermove', 20);

      assert.strictEqual(drag(view), '0px');
    });
  });
});
