import { Array, MutableHashMap, MutableRef, Number, Option, type Types } from 'effect';
import { createMixin, on } from 'remix/component';

import { isZoomed, panBy, type ScreenPoint, toggledAt, UNZOOMED, zoomAround, type ZoomFrame, type ZoomView } from '#src/lib/zoom-view.ts';

/**
 * Arguments of {@link panZoom}: whether the host is the one on screen; a host taken off screen is drawn as it is
 * again. Remix demands a mutable argument tuple.
 */
type PanZoomArguments = Types.Mutable<readonly [isShown: boolean]>;

/**
 * How far a pinching trackpad or a Ctrl-scrolled wheel scrolls to double or halve the scale, in pixels.
 */
const WHEEL_DOUBLING = 200;

/**
 * The fingers or pointers pressed on a host, by pointer id, where each was last seen.
 */
type Pressed = MutableHashMap.MutableHashMap<number, ScreenPoint>;

/**
 * What a gesture changes: the host's view as it is, and the frame the host is zoomed in.
 */
interface Gesture {
  readonly frame: ZoomFrame;
  readonly view: ZoomView;
}

/**
 * Two pressed points, before and after one of them moved.
 */
interface Pinch {
  readonly after: readonly [ScreenPoint, ScreenPoint];
  readonly before: readonly [ScreenPoint, ScreenPoint];
}

/**
 * Where a pointer event happened on the screen.
 */
const pointOf = (event: Pick<MouseEvent, 'clientX' | 'clientY'>): ScreenPoint => {
  return {
    x: event.clientX,
    y: event.clientY,
  };
};

/**
 * The gesture on a host: its view, and its container's box, which neither zooms nor pans, as its unzoomed frame.
 */
const gestureOn = (host: HTMLElement, view: MutableRef.MutableRef<ZoomView>): Gesture => {
  const box = (host.parentElement ?? host).getBoundingClientRect();

  return {
    frame: {
      centre: {
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
      },
      height: box.height,
      width: box.width,
    },
    view: MutableRef.get(view),
  };
};

/**
 * Draws a view on its host: the scale and offsets as the custom properties its stylesheet transforms it by, and
 * `data-zoomed` while it is zoomed in, so its stylesheet can claim every touch gesture for the host.
 */
const draw = (host: HTMLElement, view: ZoomView) => {
  host.style.setProperty('--zoom-scale', `${view.scale}`);
  host.style.setProperty('--zoom-x', `${view.x}px`);
  host.style.setProperty('--zoom-y', `${view.y}px`);
  host.toggleAttribute('data-zoomed', isZoomed(view));
};

/**
 * The midpoint of two pressed points and how far apart they are.
 */
const spanOf = (first: ScreenPoint, second: ScreenPoint) => {
  return {
    distance: Math.hypot(second.x - first.x, second.y - first.y),
    midpoint: {
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2,
    },
  };
};

/**
 * The view after a pinch moved one of two fingers: scaled by how much farther apart they are, around their
 * midpoint, and moved with it.
 */
const pinched = ({ frame, view }: Gesture, { after, before }: Pinch) => {
  const was = spanOf(...before);
  const is = spanOf(...after);

  const scaled = zoomAround(view, frame, {
    factor: is.distance / Number.max(was.distance, 1),
    point: is.midpoint,
  });

  return panBy(scaled, frame, {
    x: is.midpoint.x - was.midpoint.x,
    y: is.midpoint.y - was.midpoint.y,
  });
};

/**
 * The pinch two pressed fingers make, before and after one of them moved; none unless exactly two are pressed.
 */
const pinchOf = (before: readonly ScreenPoint[], after: readonly ScreenPoint[]): Option.Option<Pinch> => {
  const [firstBefore, secondBefore] = before;
  const [firstAfter, secondAfter] = after;

  if (firstBefore === undefined || secondBefore === undefined || firstAfter === undefined || secondAfter === undefined) {
    return Option.none();
  }

  return Option.some({
    after: [firstAfter, secondAfter],
    before: [firstBefore, secondBefore],
  });
};

/**
 * The view after a pressed pointer moved: two fingers pinch, one pointer pans a zoomed view, and a pointer on a view
 * drawn as it is, or one that hovers without being pressed, leaves it to the page, so a swipe still moves between
 * images.
 */
const moved = (gesture: Gesture, pressed: Pressed, event: PointerEvent): Option.Option<ZoomView> => {
  const previous = MutableHashMap.get(pressed, event.pointerId);

  if (Option.isNone(previous)) {
    return Option.none();
  }

  const before = Array.fromIterable(MutableHashMap.values(pressed));
  MutableHashMap.set(pressed, event.pointerId, pointOf(event));
  const pinch = pinchOf(before, Array.fromIterable(MutableHashMap.values(pressed)));

  if (Option.isSome(pinch)) {
    return Option.some(pinched(gesture, pinch.value));
  }

  return Option.map(Option.liftPredicate(gesture.view, isZoomed), (zoomed) => {
    return panBy(zoomed, gesture.frame, {
      x: event.clientX - previous.value.x,
      y: event.clientY - previous.value.y,
    });
  });
};

/**
 * The view after a wheel turn: a pinching trackpad or a Ctrl-scrolled wheel zooms around the pointer, and any other
 * scroll pans a zoomed view; a scroll over a view drawn as it is is left to the page.
 */
const wheeled = ({ frame, view }: Gesture, event: WheelEvent): Option.Option<ZoomView> => {
  if (event.ctrlKey) {
    return Option.some(
      zoomAround(view, frame, {
        factor: 2 ** (-event.deltaY / WHEEL_DOUBLING),
        point: pointOf(event),
      }),
    );
  }

  return Option.map(Option.liftPredicate(view, isZoomed), (zoomed) => {
    return panBy(zoomed, frame, {
      x: -event.deltaX,
      y: -event.deltaY,
    });
  });
};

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
 * The listeners that zoom and pan a host: each turns its event into a changed view, which is drawn and kept, and
 * cancels what the page would otherwise do with the event; a pointer lifted or cancelled is forgotten, and a move of
 * two fingers is kept from the page.
 */
const zoomListeners = (view: MutableRef.MutableRef<ZoomView>, pressed: Pressed) => {
  /**
   * Draws and keeps a changed view, cancelling the event it came from.
   */
  const show = (event: Event, host: HTMLElement, next: Option.Option<ZoomView>) => {
    Option.map(next, (changed) => {
      event.preventDefault();
      MutableRef.set(view, changed);
      draw(host, changed);
    });
  };

  /**
   * Forgets a pointer that was lifted or cancelled.
   */
  const release = (event: PointerEvent) => {
    MutableHashMap.remove(pressed, event.pointerId);
  };

  return [
    on<HTMLElement, 'pointerdown'>('pointerdown', (event) => {
      MutableHashMap.set(pressed, event.pointerId, pointOf(event));
    }),
    on<HTMLElement, 'pointermove'>('pointermove', (event) => {
      show(event, event.currentTarget, moved(gestureOn(event.currentTarget, view), pressed, event));
    }),
    PINCH_GUARD,
    on<HTMLElement, 'pointerup'>('pointerup', release),
    on<HTMLElement, 'pointercancel'>('pointercancel', release),
    on<HTMLElement, 'wheel'>('wheel', (event) => {
      show(event, event.currentTarget, wheeled(gestureOn(event.currentTarget, view), event));
    }),
    on<HTMLElement, 'dblclick'>('dblclick', (event) => {
      const { frame, view: current } = gestureOn(event.currentTarget, view);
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
    const listeners = zoomListeners(view, MutableHashMap.empty());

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
