import { Array, Match, Number, Option, pipe, Predicate } from 'effect';

import { isKeyOf } from '#src/shared/lib/key-of.ts';
import type { Pointer, PointerMove, PressedPointers } from '#src/shared/model/pressed-pointers.ts';
import { isZoomed, panBy, type ScreenPoint, UNZOOMED, zoomAround, type ZoomFrame, type ZoomView } from '#src/shared/model/zoom-view.ts';

/**
 * How far a pinching trackpad or a Ctrl-scrolled wheel scrolls to double or halve the scale, in pixels.
 */
const WHEEL_DOUBLING = 200;

/**
 * What one press of the zoom-in key multiplies the scale by, and the zoom-out key divides it by.
 */
const KEY_FACTOR = 1.5;

/**
 * How far one press of an arrow key pans a zoomed view, in pixels.
 */
const KEY_PAN = 48;

/**
 * How each arrow key pans a zoomed view: the picture moves away from the arrow's side, showing more of it.
 */
const PAN_KEYS = {
  ArrowDown: {
    x: 0,
    y: -KEY_PAN,
  },
  ArrowLeft: {
    x: KEY_PAN,
    y: 0,
  },
  ArrowRight: {
    x: -KEY_PAN,
    y: 0,
  },
  ArrowUp: {
    x: 0,
    y: KEY_PAN,
  },
} satisfies {
  readonly [key: string]: ScreenPoint;
};

/**
 * What a gesture changes: the host's view as it is, and the frame the host is zoomed in.
 */
export interface Gesture {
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
export const pointOf = (event: Pick<MouseEvent, 'clientX' | 'clientY'>): ScreenPoint => {
  return {
    x: event.clientX,
    y: event.clientY,
  };
};

/**
 * The pointer of a pointer event, where it is now.
 */
export const pointerOf = (event: PointerEvent): Pointer => {
  return {
    id: event.pointerId,
    point: pointOf(event),
  };
};

/**
 * The gesture on a host showing a view: the view, and the host's container's box, which neither zooms nor pans, as its
 * unzoomed frame.
 */
export const gestureOn = (host: HTMLElement, view: ZoomView): Gesture => {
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
    view,
  };
};

/**
 * Draws a view on its host: the scale and offsets as the custom properties its stylesheet transforms it by, and
 * `data-zoomed` while it is zoomed in, so its stylesheet can claim every touch gesture for the host.
 */
export const draw = (host: HTMLElement, view: ZoomView) => {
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
 * Where the pressed pointers are, in the order they were pressed.
 */
const pointsOf = (pressed: PressedPointers) => {
  return Array.map(pressed, ({ point }) => {
    return point;
  });
};

/**
 * The pinch two pressed fingers make, before and after one of them moved; none unless exactly two are pressed.
 */
const pinchOf = (before: readonly ScreenPoint[], after: readonly ScreenPoint[]): Option.Option<Pinch> => {
  const [firstBefore, secondBefore] = before;
  const [firstAfter, secondAfter] = after;

  if (Predicate.isUndefined(firstBefore) || Predicate.isUndefined(secondBefore) || Predicate.isUndefined(firstAfter) || Predicate.isUndefined(secondAfter)) {
    return Option.none();
  }

  return Option.some({
    after: [firstAfter, secondAfter],
    before: [firstBefore, secondBefore],
  });
};

/**
 * The view after a pressed pointer moved: two fingers pinch, one pointer pans a zoomed view, and a pointer on a view
 * drawn as it is leaves the move to the page, so a swipe still moves between images.
 */
export const moved = (gesture: Gesture, { after, before, from }: PointerMove, to: ScreenPoint): Option.Option<ZoomView> => {
  const pinch = pinchOf(pointsOf(before), pointsOf(after));

  if (Option.isSome(pinch)) {
    return Option.some(pinched(gesture, pinch.value));
  }

  return Option.map(Option.liftPredicate(gesture.view, isZoomed), (zoomed) => {
    return panBy(zoomed, gesture.frame, {
      x: to.x - from.x,
      y: to.y - from.y,
    });
  });
};

/**
 * The view after a wheel turn: a pinching trackpad or a Ctrl-scrolled wheel zooms around the pointer, and any other
 * scroll pans a zoomed view; a scroll over a view drawn as it is is left to the page.
 */
export const wheeled = ({ frame, view }: Gesture, event: WheelEvent): Option.Option<ZoomView> => {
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
 * The view scaled by a factor around the frame's centre.
 */
const zoomedBy = ({ frame, view }: Gesture, factor: number) => {
  return Option.some(
    zoomAround(view, frame, {
      factor,
      point: frame.centre,
    }),
  );
};

/**
 * The view panned by a movement, when it is zoomed; a view drawn as it is leaves the key to the page.
 */
const pannedBy = ({ frame, view }: Gesture, movement: ScreenPoint) => {
  return Option.map(Option.liftPredicate(view, isZoomed), (zoomed) => {
    return panBy(zoomed, frame, movement);
  });
};

/**
 * The view after a key press on the focused host: `+` (or `=`) and `-` zoom around the centre, `0` draws a zoomed view
 * as it is again, and an arrow key pans a zoomed view to show more of that side; every other key, and an arrow or `0`
 * on a view drawn as it is, is left to the page, so the arrows still move between images.
 */
export const keyed = (gesture: Gesture, key: string): Option.Option<ZoomView> => {
  return Match.value(key).pipe(
    Match.whenOr('+', '=', () => {
      return zoomedBy(gesture, KEY_FACTOR);
    }),
    Match.when('-', () => {
      return zoomedBy(gesture, 1 / KEY_FACTOR);
    }),
    Match.when('0', () => {
      return Option.as(Option.liftPredicate(gesture.view, isZoomed), UNZOOMED);
    }),
    Match.orElse(() => {
      return pipe(
        Option.liftPredicate(key, isKeyOf(PAN_KEYS)),
        Option.flatMap((known) => {
          return pannedBy(gesture, PAN_KEYS[known]);
        }),
      );
    }),
  );
};
