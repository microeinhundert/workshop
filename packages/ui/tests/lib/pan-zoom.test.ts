// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { type ComponentView, renderScoped } from '@studio/test-kit/component-views.ts';
import { Effect } from 'effect';
import { createElement, type Handle } from 'remix/component';

import { panZoom } from '#src/lib/pan-zoom.tsx';

/**
 * Props of {@link ZoomProbe}: whether its picture is the one on screen.
 */
interface ZoomProbeProps {
  readonly isShown: boolean;
}

/**
 * A picture that zooms and pans inside its frame.
 */
const ZoomProbe = (handle: Handle<ZoomProbeProps>) => {
  return () => {
    return createElement(
      'div',
      {},
      createElement('span', {
        id: 'picture',
        mix: panZoom(handle.props.isShown),
      }),
    );
  };
};

/**
 * Renders the picture on screen.
 */
const renderPicture = () => {
  return renderScoped(
    createElement(ZoomProbe, {
      isShown: true,
    }),
  );
};

/**
 * The picture, which every gesture targets.
 */
const picture = (view: ComponentView) => {
  return view.$('#picture');
};

/**
 * The scale the picture is drawn at, and whether it is marked zoomed.
 */
const drawn = (view: ComponentView) => {
  return [picture(view)?.style.getPropertyValue('--zoom-scale'), picture(view)?.dataset.zoomed !== undefined];
};

/**
 * Double clicks the picture.
 */
const doubleClick = (view: ComponentView) => {
  picture(view)?.dispatchEvent(
    new MouseEvent('dblclick', {
      bubbles: true,
    }),
  );
};

/**
 * Sends one event of a pointer, at a place along the horizontal axis, to the picture and returns it.
 */
const point = (view: ComponentView, type: 'pointerdown' | 'pointermove' | 'pointerup', { clientX, pointerId }: Required<Pick<PointerEventInit, 'clientX' | 'pointerId'>>) => {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX,
    pointerId,
  });

  picture(view)?.dispatchEvent(event);

  return event;
};

describe('Pan and zoom', () => {
  it.effect('zooms by how far two pressed pointers spread', () => {
    return Effect.gen(function* () {
      const view = yield* renderPicture();
      point(view, 'pointerdown', {
        clientX: 0,
        pointerId: 1,
      });
      point(view, 'pointerdown', {
        clientX: 10,
        pointerId: 2,
      });

      point(view, 'pointermove', {
        clientX: 20,
        pointerId: 2,
      });

      assert.deepStrictEqual(drawn(view), ['2', true]);
    });
  });

  it.effect('takes a drag over a zoomed picture from the page', () => {
    return Effect.gen(function* () {
      const view = yield* renderPicture();
      doubleClick(view);
      point(view, 'pointerdown', {
        clientX: 0,
        pointerId: 1,
      });

      const move = point(view, 'pointermove', {
        clientX: 40,
        pointerId: 1,
      });

      assert.isTrue(move.defaultPrevented);
    });
  });

  it.effect('ignores the move of a pointer that was lifted', () => {
    return Effect.gen(function* () {
      const view = yield* renderPicture();
      doubleClick(view);
      point(view, 'pointerdown', {
        clientX: 0,
        pointerId: 1,
      });
      point(view, 'pointerup', {
        clientX: 0,
        pointerId: 1,
      });

      const move = point(view, 'pointermove', {
        clientX: 40,
        pointerId: 1,
      });

      assert.isFalse(move.defaultPrevented);
    });
  });

  it.effect('zooms in on a double click', () => {
    return Effect.gen(function* () {
      const view = yield* renderPicture();

      doubleClick(view);

      assert.deepStrictEqual(drawn(view), ['2.5', true]);
    });
  });

  it.effect('zooms back out on a second double click', () => {
    return Effect.gen(function* () {
      const view = yield* renderPicture();

      doubleClick(view);
      doubleClick(view);

      assert.deepStrictEqual(drawn(view), ['1', false]);
    });
  });

  it.effect('leaves a drag over a picture drawn as it is to the page, so a swipe still moves between pictures', () => {
    return Effect.gen(function* () {
      const view = yield* renderPicture();

      const move = new PointerEvent('pointermove', {
        bubbles: true,
        cancelable: true,
        clientX: 40,
        pointerId: 1,
      });

      picture(view)?.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          pointerId: 1,
        }),
      );
      picture(view)?.dispatchEvent(move);

      assert.isFalse(move.defaultPrevented);
    });
  });

  it.effect('draws the picture as it is again once it is taken off screen', () => {
    return Effect.gen(function* () {
      const view = yield* renderPicture();
      doubleClick(view);

      view.root.render(
        createElement(ZoomProbe, {
          isShown: false,
        }),
      );
      view.root.flush();

      assert.deepStrictEqual(drawn(view), ['1', false]);
    });
  });

  it.effect('keeps a two-finger move from the page, so it pinches instead of swiping', () => {
    return Effect.gen(function* () {
      const view = yield* renderPicture();

      const move = new TouchEvent('touchmove', {
        bubbles: true,
        cancelable: true,
        touches: [
          new Touch({
            identifier: 1,
            target: document.body,
          }),
          new Touch({
            identifier: 2,
            target: document.body,
          }),
        ],
      });

      picture(view)?.dispatchEvent(move);

      assert.isTrue(move.defaultPrevented);
    });
  });
});
