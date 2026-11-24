import { onEvent } from '@studio/ui/lib/component-programs.ts';
import { snapTo } from '@studio/ui/lib/snap-to.ts';
import { Array, Effect, Option } from 'effect';
import type { Handle, RemixNode } from 'remix/component';

import { slideStep } from '#src/features/results/model/slide-keys.ts';
import { slidePosition, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { ViewerSlide } from '#src/features/results/ui/viewer-slide/viewer-slide.tsx';

import styles from '#src/features/results/ui/viewer-stage/viewer-stage.module.css';

/**
 * Props of {@link ViewerStage}: the images it shows, the one it opens at, and the control that leaves the viewer.
 */
interface ViewerStageProps {
  readonly close: RemixNode;
  readonly images: readonly ViewerImage[];
  readonly start: number;
}

/**
 * The full-screen viewer: one slide per image on a horizontal strip that snaps to whole slides, so a swipe, a
 * trackpad scroll, an arrow key on the focused strip or an arrow link moves to the neighbouring image; it opens at the
 * `start` image and floats the control that leaves it in the top left corner.
 */
export const ViewerStage = (handle: Handle<ViewerStageProps>) => {
  /**
   * Moves the strip a whole slide back or on for an arrow key, leaving every other key to the browser.
   */
  const step = onEvent(handle, 'keydown', (event) => {
    return Option.match(slideStep(event.key), {
      onNone: () => {
        return Effect.void;
      },
      onSome: (slides) => {
        return Effect.sync(() => {
          event.preventDefault();
          event.currentTarget.scrollBy({
            left: slides * event.currentTarget.clientWidth,
          });
        });
      },
    });
  });

  return () => {
    const { close, images, start } = handle.props;

    return (
      <div class={styles.stage}>
        <div aria-label="Images" aria-roledescription="carousel" class={styles.strip} mix={[snapTo(start), step]}>
          {Array.map(images, (image, index) => {
            return <ViewerSlide image={image} key={image.favorite.requestId} next={Array.get(images, index + 1)} position={slidePosition(index, images.length)} previous={Array.get(images, index - 1)} />;
          })}
        </div>
        <div class={styles.close}>{close}</div>
      </div>
    );
  };
};
