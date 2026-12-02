// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect, Predicate, Struct } from 'effect';

import { PanZoom } from '#src/shared/ui/pan-zoom/pan-zoom.ts';

/**
 * A cancelable event of a frame, as the browser sends it.
 */
const CANCELABLE = {
  bubbles: true,
  cancelable: true,
};

/**
 * Sends the frame a key press and tells whether the frame took it from the page.
 */
const pressKey = (frame: HTMLElement, key: string) => {
  return !frame.dispatchEvent(
    new KeyboardEvent('keydown', {
      ...CANCELABLE,
      key,
    }),
  );
};

/**
 * Sends the frame an event of a pointer at a place on the screen and tells whether the frame took it from the page.
 */
const sendPointer = (frame: HTMLElement, type: string, pointer: Pick<PointerEventInit, 'clientX' | 'pointerId'>) => {
  return !frame.dispatchEvent(new PointerEvent(type, Struct.assign(CANCELABLE, pointer)));
};

/**
 * A wheel turn of a pinching trackpad, which holds Ctrl. happy-dom's wheel event leaves out the modifier keys, so the
 * turn tells it itself.
 */
class TrackpadPinch extends WheelEvent {
  /**
   * Ctrl is held throughout the pinch.
   */
  override get ctrlKey() {
    return true;
  }
}

/**
 * Sends the frame a wheel turn and tells whether the frame took it from the page.
 */
const turnWheel = (frame: HTMLElement, turn: WheelEvent) => {
  return !frame.dispatchEvent(turn);
};

/**
 * A cancelable wheel turn by the given distances.
 */
const wheelTurn = (init: WheelEventInit) => {
  return new WheelEvent('wheel', Struct.assign(CANCELABLE, init));
};

/**
 * The scale the frame is drawn at, and whether it is marked zoomed.
 */
const drawnScale = (frame: HTMLElement) => {
  return [frame.style.getPropertyValue('--zoom-scale'), Predicate.isNotUndefined(frame.dataset.zoomed)];
};

/**
 * A picture's frame on screen, whose gestures are tracked once it is hydrated: a zoom-out key press on a view drawn as
 * it is changes nothing, but is taken from the page.
 */
const trackedFrame = Effect.fnUntraced(function* () {
  const view = yield* renderedView((h) => {
    return h.main.children(
      h.div.children(
        PanZoom(h, {
          props: {
            isShown: true,
            label: 'Zoomable picture',
          },
          view: h.img.attrs({
            alt: 'A lighthouse',
            src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
          }),
        }),
      ),
    );
  });

  const frame = view.querySelector<HTMLElement>('[role="group"]');

  assert.isNotNull(frame);

  assert.isTrue(pressKey(frame, '-'));

  return frame;
});

layer(TestHost.layer())('PanZoom gestures', (it) => {
  it.effect('zooms in with +, back to the view as it is with 0, and leaves every other key to the page', () => {
    return Effect.gen(function* () {
      const frame = yield* trackedFrame();

      const zoomedIn = pressKey(frame, '+');
      const zoomed = drawnScale(frame);
      const reset = pressKey(frame, '0');
      const other = pressKey(frame, 'Enter');

      assert.deepStrictEqual([zoomedIn, zoomed, reset, drawnScale(frame), other], [true, ['1.5', true], true, ['1', false], false]);
    });
  });

  it.effect('zooms around the pointer on a pinching trackpad, and leaves a plain scroll of a view drawn as it is to the page', () => {
    return Effect.gen(function* () {
      const frame = yield* trackedFrame();

      const scrolled = turnWheel(
        frame,
        wheelTurn({
          deltaY: 100,
        }),
      );

      const pinched = turnWheel(
        frame,
        new TrackpadPinch(
          'wheel',
          Struct.assign(CANCELABLE, {
            deltaY: -200,
          }),
        ),
      );

      const zoomed = drawnScale(frame);

      const panned = turnWheel(
        frame,
        wheelTurn({
          deltaX: 10,
        }),
      );

      assert.deepStrictEqual([scrolled, pinched, zoomed, panned], [false, true, ['2', true], true]);
    });
  });

  it.effect('toggles the zoom with a double click', () => {
    return Effect.gen(function* () {
      const frame = yield* trackedFrame();

      const zoomedIn = !frame.dispatchEvent(new MouseEvent('dblclick', CANCELABLE));
      const zoomed = drawnScale(frame);

      frame.dispatchEvent(new MouseEvent('dblclick', CANCELABLE));

      assert.deepStrictEqual([zoomedIn, zoomed, drawnScale(frame)], [true, ['2.5', true], ['1', false]]);
    });
  });

  it.effect('scales by how far two fingers spread, then drags the zoomed view with one, and leaves a lone drag of a view drawn as it is to the page', () => {
    return Effect.gen(function* () {
      const frame = yield* trackedFrame();

      sendPointer(frame, 'pointerdown', {
        clientX: 0,
        pointerId: 1,
      });

      const lone = sendPointer(frame, 'pointermove', {
        clientX: 10,
        pointerId: 1,
      });

      sendPointer(frame, 'pointerdown', {
        clientX: 100,
        pointerId: 2,
      });

      const spread = sendPointer(frame, 'pointermove', {
        clientX: 190,
        pointerId: 2,
      });

      const zoomed = drawnScale(frame);

      sendPointer(frame, 'pointerup', {
        clientX: 190,
        pointerId: 2,
      });

      const dragged = sendPointer(frame, 'pointermove', {
        clientX: 30,
        pointerId: 1,
      });

      const hovering = sendPointer(frame, 'pointermove', {
        clientX: 30,
        pointerId: 3,
      });

      sendPointer(frame, 'pointercancel', {
        clientX: 30,
        pointerId: 1,
      });

      assert.deepStrictEqual([lone, spread, zoomed, dragged, hovering], [false, true, ['2', true], true, false]);
    });
  });
});
