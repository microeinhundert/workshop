import { classNames } from '@studio/ui/lib/class-names.ts';
import { Option } from 'effect';
import type { Handle } from 'remix/component';

import type { BoundingBox } from '#src/features/drafts/model/bounding-box.ts';
import { boxRect } from '#src/features/results/model/layout-boxes.ts';
import type { Dimensions } from '#src/shared/model/images.ts';

import styles from '#src/features/results/ui/layout-frame/layout-frame.module.css';

/**
 * Props of {@link LayoutFrame}: the box to mark, if the row has one, the dimensions of the image it lands in and the
 * class that sizes the frame.
 */
interface LayoutFrameProps {
  readonly box: BoundingBox | null;
  readonly class?: string;
  readonly dimensions: Dimensions;
}

/**
 * A frame of the image's aspect ratio with a layout box marked where it lands in the image; empty for a row that
 * removes an element. Decorative, since the box's coordinates are written beside it.
 */
export const LayoutFrame = (handle: Handle<LayoutFrameProps>) => {
  return () => {
    const { box, dimensions } = handle.props;

    const marked = Option.map(Option.fromNullOr(box), (target) => {
      return boxRect(target, dimensions);
    });

    return (
      <svg aria-hidden="true" class={classNames(styles.frame, handle.props.class)} viewBox={`0 0 ${dimensions.width} ${dimensions.height}`}>
        <rect class={styles.canvas} height={dimensions.height} width={dimensions.width} x={0} y={0} />
        {Option.match(marked, {
          onNone: () => {
            return null;
          },
          onSome: (rect) => {
            return <rect class={styles.box} height={rect.height} width={rect.width} x={rect.x} y={rect.y} />;
          },
        })}
      </svg>
    );
  };
};
