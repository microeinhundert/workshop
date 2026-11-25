import type { Handle, RemixNode } from 'remix/component';

/**
 * Props of {@link OutlineIcon}: the strokes the icon draws.
 */
interface OutlineIconProps {
  readonly children?: RemixNode;
}

/**
 * Props of {@link OutlineIconDot}: where on the 24-unit grid the dot sits.
 */
interface OutlineIconDotProps {
  readonly x: number;
  readonly y: number;
}

/**
 * The frame every icon draws in, so all icons share one style: a decorative 24-unit SVG whose strokes are 1.75 units
 * wide, with round ends and corners, in the current text color and without fill. An icon keeps its strokes inside
 * 3.5–20.5 on both axes.
 */
export const OutlineIcon = (handle: Handle<OutlineIconProps>) => {
  return () => {
    return (
      <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" viewBox="0 0 24 24">
        {handle.props.children}
      </svg>
    );
  };
};

/**
 * A round dot, drawn heavier than the strokes so it reads at small sizes: the point of an exclamation mark or of a
 * letter i, or a light in a picture.
 */
export const OutlineIconDot = (handle: Handle<OutlineIconDotProps>) => {
  return () => {
    const { x, y } = handle.props;

    return <path d={`M${x} ${y}h.01`} stroke-width="2.5" />;
  };
};
