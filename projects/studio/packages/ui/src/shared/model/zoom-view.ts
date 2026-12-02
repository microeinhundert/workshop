import { Number } from 'effect';

/**
 * How an element is zoomed and panned: its scale and how far its centre is moved, in pixels.
 */
export interface ZoomView {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

/**
 * A point or a movement on the screen, in pixels.
 */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * The frame an element is zoomed in: where its centre is on the screen and how large it is drawn unzoomed.
 */
export interface ZoomFrame {
  readonly centre: ScreenPoint;
  readonly height: number;
  readonly width: number;
}

/**
 * The scales a view keeps to: drawn as it is at the least, four times as large at the most.
 */
const SCALE_LIMITS = {
  maximum: 4,
  minimum: 1,
};

/**
 * The scale a double tap zooms an unzoomed view to.
 */
const TAP_SCALE = 2.5;

/**
 * A view drawn as it is: unzoomed and centred.
 */
export const UNZOOMED: ZoomView = {
  scale: 1,
  x: 0,
  y: 0,
};

/**
 * Whether a view is zoomed in.
 */
export const isZoomed = (view: ZoomView) => {
  return view.scale > SCALE_LIMITS.minimum;
};

/**
 * Keeps one offset within the overhang of a zoomed side, so the element never leaves a gap at the frame's edge.
 */
const withinOverhang = (offset: number, length: number, scale: number) => {
  const overhang = (length * (scale - 1)) / 2;

  return Number.clamp(offset, {
    maximum: overhang,
    minimum: -overhang,
  });
};

/**
 * A view kept within its limits: a scale between the limits, and offsets that leave no gap at the frame's edges.
 */
const bounded = (view: ZoomView, frame: ZoomFrame): ZoomView => {
  const scale = Number.clamp(view.scale, SCALE_LIMITS);

  return {
    scale,
    x: withinOverhang(view.x, frame.width, scale),
    y: withinOverhang(view.y, frame.height, scale),
  };
};

/**
 * A change of scale: the factor the scale is multiplied by and the point on the screen it happens around.
 */
export interface ZoomStep {
  readonly factor: number;
  readonly point: ScreenPoint;
}

/**
 * The view scaled by a step around its point on the screen, which stays under the finger or pointer as the element
 * grows or shrinks around it.
 */
export const zoomAround = (view: ZoomView, frame: ZoomFrame, { factor, point }: ZoomStep): ZoomView => {
  const scale = Number.clamp(view.scale * factor, SCALE_LIMITS);
  const applied = scale / view.scale;

  const fromCentre = {
    x: point.x - frame.centre.x,
    y: point.y - frame.centre.y,
  };

  return bounded(
    {
      scale,
      x: fromCentre.x - (fromCentre.x - view.x) * applied,
      y: fromCentre.y - (fromCentre.y - view.y) * applied,
    },
    frame,
  );
};

/**
 * The view moved by a drag, kept within the frame.
 */
export const panBy = (view: ZoomView, frame: ZoomFrame, movement: ScreenPoint): ZoomView => {
  return bounded(
    {
      ...view,
      x: view.x + movement.x,
      y: view.y + movement.y,
    },
    frame,
  );
};

/**
 * What a double tap does: zooms an unzoomed view in around the tapped point, and draws a zoomed one as it is again.
 */
export const toggledAt = (view: ZoomView, frame: ZoomFrame, point: ScreenPoint): ZoomView => {
  if (isZoomed(view)) {
    return UNZOOMED;
  }

  return zoomAround(view, frame, {
    factor: TAP_SCALE,
    point,
  });
};
