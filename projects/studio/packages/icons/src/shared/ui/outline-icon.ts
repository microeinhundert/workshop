import type { Html } from '@effect/ui/html';

/**
 * Props of {@link OutlineIconDot}: where on the 24-unit grid the dot sits.
 */
export interface OutlineIconDotProps {
  readonly x: number;
  readonly y: number;
}

/**
 * Options of {@link OutlineIconDot}.
 */
export interface OutlineIconDotOptions {
  /**
   * The props of the dot.
   */
  readonly props: OutlineIconDotProps;
}

/**
 * The frame every icon draws in, so all icons share one style: a decorative 24-unit SVG whose strokes are 1.75 units
 * wide, with round ends and corners, in the current text color and without fill. An icon keeps its strokes inside
 * 3.5–20.5 on both axes; the caller chains the strokes as its children.
 */
export const OutlineIcon = <Msg>(h: Html.H<Msg>) => {
  return h.svg.attrs({
    'aria-hidden': 'true',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'stroke-width': '1.75',
    viewBox: '0 0 24 24',
  });
};

/**
 * A round dot, drawn heavier than the strokes so it reads at small sizes: the point of an exclamation mark or of a
 * letter i, or a light in a picture.
 */
export const OutlineIconDot = <Msg>(h: Html.H<Msg>, options: OutlineIconDotOptions) => {
  const { x, y } = options.props;

  return h.path.attr('d', `M${x} ${y}h.01`).attr('stroke-width', '2.5');
};
