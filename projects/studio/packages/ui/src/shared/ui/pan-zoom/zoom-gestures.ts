import { Mount } from '@effect/ui';
import { Effect, Function, MutableRef, Option, Schema, Stream } from 'effect';

import { onEach } from '#src/shared/lib/event-streams.ts';
import { draw, type Gesture, gestureOn, keyed, moved, pointerOf, pointOf, wheeled } from '#src/shared/lib/zoom-gestures.ts';
import { moveTo, type PointerMove, press, type PressedPointers, release } from '#src/shared/model/pressed-pointers.ts';
import { isZoomed, toggledAt, UNZOOMED, type ZoomView } from '#src/shared/model/zoom-view.ts';

/**
 * A host being zoomed and panned: the element, and the view it is drawn at.
 */
interface Zooming {
  readonly host: HTMLElement;
  readonly view: MutableRef.MutableRef<ZoomView>;
}

/**
 * The gesture on a zooming host as it is now.
 */
const gestureNow = ({ host, view }: Zooming): Gesture => {
  return gestureOn(host, MutableRef.get(view));
};

/**
 * Draws and keeps a changed view, cancelling the event it came from; none leaves the event to the page.
 */
const show = ({ host, view }: Zooming, event: Event, next: Option.Option<ZoomView>) => {
  Option.match(next, {
    onNone: Function.constVoid,
    onSome: (changed) => {
      event.preventDefault();
      MutableRef.set(view, changed);
      draw(host, changed);
    },
  });
};

/**
 * The listeners that keep track of the pressed pointers: one pressed is remembered, one lifted or cancelled is
 * forgotten, and each move of a pressed one is handed on; a pointer that only hovers changes nothing.
 */
const pointerSteps = (host: HTMLElement, onMove: (event: PointerEvent, move: PointerMove) => void) => {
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
    onEach<PointerEvent>(host, 'pointerdown', (event) => {
      MutableRef.update(pressed, (current) => {
        return press(current, pointerOf(event));
      });
    }),
    onEach<PointerEvent>(host, 'pointermove', (event) => {
      Option.match(moveTo(MutableRef.get(pressed), pointerOf(event)), {
        onNone: Function.constVoid,
        onSome: (move) => {
          MutableRef.set(pressed, move.after);
          onMove(event, move);
        },
      });
    }),
    onEach(host, 'pointerup', lift),
    onEach(host, 'pointercancel', lift),
  ];
};

/**
 * The listeners that zoom and pan a host, each turning its event into a changed view: pointers pinch and drag, the
 * wheel zooms and scrolls, a double click toggles, a key zooms and pans, and a move of two fingers is kept from the
 * page, so a pinch that drifts sideways is not taken as a swipe that cancels it.
 */
const gestureSteps = (zooming: Zooming) => {
  const { host } = zooming;

  return [
    ...pointerSteps(host, (event, move) => {
      show(zooming, event, moved(gestureNow(zooming), move, pointOf(event)));
    }),
    onEach<TouchEvent>(host, 'touchmove', (event) => {
      if (event.touches.length > 1) {
        event.preventDefault();
      }
    }),
    onEach<WheelEvent>(host, 'wheel', (event) => {
      show(zooming, event, wheeled(gestureNow(zooming), event));
    }),
    onEach<MouseEvent>(host, 'dblclick', (event) => {
      const { frame, view } = gestureNow(zooming);
      show(zooming, event, Option.some(toggledAt(view, frame, pointOf(event))));
    }),
    onEach<KeyboardEvent>(host, 'keydown', (event) => {
      show(zooming, event, keyed(gestureNow(zooming), event.key));
    }),
  ];
};

/**
 * The args of {@link TrackZoomGestures}: whether the host is the one on screen; a host taken off screen is drawn as it
 * is again.
 */
export interface TrackZoomGesturesArgs {
  readonly isShown: boolean;
}

/**
 * Draws a host taken off screen as it is again, each time its args change.
 */
const resetOffScreen = (zooming: Zooming, changes: Stream.Stream<TrackZoomGesturesArgs>) => {
  return changes.pipe(
    Stream.runForEach(({ isShown }) => {
      return Effect.sync(() => {
        if (!isShown && zooming.view.pipe(MutableRef.get, isZoomed)) {
          MutableRef.set(zooming.view, UNZOOMED);
          draw(zooming.host, UNZOOMED);
        }
      });
    }),
    Stream.fromEffectDrain,
  );
};

/**
 * The mount that lets its host be zoomed and panned in place: two fingers pinch, a trackpad pinch or Ctrl and the wheel
 * zoom around the pointer, a double tap or double click zooms in and back out, `+`, `-` and `0` zoom the focused host
 * around its centre and the arrow keys pan it, and a zoomed host is dragged, scrolled or keyed around without leaving a
 * gap at its container's edges. The host's stylesheet transforms it by `--zoom-scale`, `--zoom-x` and `--zoom-y` and,
 * under `[data-zoomed]`, sets `touch-action: none`. It reports nothing; the view maps it to `Component.noop`.
 */
export const TrackZoomGestures = Mount.makeStream(
  'TrackZoomGestures',
  {
    args: {
      isShown: Schema.Boolean,
    },
  },
  (host: HTMLElement, _args, changes) => {
    const zooming: Zooming = {
      host,
      view: MutableRef.make(UNZOOMED),
    };

    return Stream.mergeAll([...gestureSteps(zooming), resetOffScreen(zooming, changes)], {
      concurrency: 'unbounded',
    });
  },
);
