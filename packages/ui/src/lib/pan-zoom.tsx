import { Function, MutableRef, Option, type Types } from 'effect';
import { createMixin, on } from 'remix/component';

import { moveTo, type PointerMove, press, type PressedPointers, release } from '#src/lib/pressed-pointers.ts';
import { draw, gestureOn, moved, pointerOf, pointOf, wheeled } from '#src/lib/zoom-gestures.ts';
import { isZoomed, toggledAt, UNZOOMED, type ZoomView } from '#src/lib/zoom-view.ts';

/**
 * Arguments of {@link panZoom}: whether the host is the one on screen; a host taken off screen is drawn as it is
 * again. Remix demands a mutable argument tuple.
 */
type PanZoomArguments = Types.Mutable<readonly [isShown: boolean]>;

/**
 * The listener that keeps a move of two fingers from the page, so a pinch that drifts sideways is not taken as a
 * swipe that cancels it.
 */
const PINCH_GUARD = on<HTMLElement, 'touchmove'>('touchmove', (event) => {
  if (event.touches.length > 1) {
    event.preventDefault();
  }
});

/**
 * The listeners that keep track of the pressed pointers: one pressed is remembered, one lifted or cancelled is
 * forgotten, and each move of a pressed one is handed on; a pointer that only hovers changes nothing.
 */
const pointerListeners = (onMove: (event: PointerEvent, host: HTMLElement, move: PointerMove) => void) => {
  const pressed = MutableRef.make<PressedPointers>([]);

  /**
   * Forgets a pointer that was lifted or cancelled.
   */
  const lift = (event: PointerEvent) => {
    MutableRef.update(pressed, (current) => {
      return release(current, event.pointerId);
    });
  };

  return [
    on<HTMLElement, 'pointerdown'>('pointerdown', (event) => {
      MutableRef.update(pressed, (current) => {
        return press(current, pointerOf(event));
      });
    }),
    on<HTMLElement, 'pointermove'>('pointermove', (event) => {
      Option.match(moveTo(MutableRef.get(pressed), pointerOf(event)), {
        onNone: Function.constVoid,
        onSome: (move) => {
          MutableRef.set(pressed, move.after);
          onMove(event, event.currentTarget, move);
        },
      });
    }),
    on<HTMLElement, 'pointerup'>('pointerup', lift),
    on<HTMLElement, 'pointercancel'>('pointercancel', lift),
  ];
};

/**
 * The listeners that zoom and pan a host: each turns its event into a changed view, which is drawn and kept, and
 * cancels what the page would otherwise do with the event; a move of two fingers is kept from the page.
 */
const zoomListeners = (view: MutableRef.MutableRef<ZoomView>) => {
  /**
   * Draws and keeps a changed view, cancelling the event it came from.
   */
  const show = (event: Event, host: HTMLElement, next: Option.Option<ZoomView>) => {
    Option.match(next, {
      onNone: Function.constVoid,
      onSome: (changed) => {
        event.preventDefault();
        MutableRef.set(view, changed);
        draw(host, changed);
      },
    });
  };

  return [
    ...pointerListeners((event, host, move) => {
      show(event, host, moved(gestureOn(host, MutableRef.get(view)), move, pointOf(event)));
    }),
    PINCH_GUARD,
    on<HTMLElement, 'wheel'>('wheel', (event) => {
      show(event, event.currentTarget, wheeled(gestureOn(event.currentTarget, MutableRef.get(view)), event));
    }),
    on<HTMLElement, 'dblclick'>('dblclick', (event) => {
      const { frame, view: current } = gestureOn(event.currentTarget, MutableRef.get(view));
      show(event, event.currentTarget, Option.some(toggledAt(current, frame, pointOf(event))));
    }),
  ];
};

/**
 * Mixin that lets its host be zoomed and panned in place: two fingers pinch, a trackpad pinch or Ctrl and the wheel
 * zoom around the pointer, a double tap or double click zooms in and back out, and a zoomed host is dragged or
 * scrolled around without leaving a gap at its container's edges. The host's stylesheet transforms it by
 * `--zoom-scale`, `--zoom-x` and `--zoom-y` and, under `[data-zoomed]`, sets `touch-action: none` so the page
 * does not scroll while the host is zoomed. A host taken off screen is drawn as it is again.
 */
export const panZoom = createMixin<HTMLElement, PanZoomArguments>(
  (handle) => {
    const view = MutableRef.make(UNZOOMED);
    const listeners = zoomListeners(view);

    return (isShown) => {
      handle.queueTask((host) => {
        if (!isShown && isZoomed(MutableRef.get(view))) {
          MutableRef.set(view, UNZOOMED);
          draw(host, UNZOOMED);
        }
      });

      return <handle.element mix={listeners} />;
    };
  },
  {
    ssr: false,
  },
);
