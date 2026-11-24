import { type ComponentProgram, onEvent } from '@studio/ui/lib/component-programs.ts';
import { snapTo, visibleSlide } from '@studio/ui/lib/snap-to.ts';
import { Array, Effect, Equal, MutableRef, Option } from 'effect';
import type { Handle, RemixNode } from 'remix/component';

import { slideStep } from '#src/features/results/model/slide-keys.ts';
import { imageKey, slidePosition, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { ViewerSlide } from '#src/features/results/ui/viewer-slide/viewer-slide.tsx';

import styles from '#src/features/results/ui/viewer-stage/viewer-stage.module.css';

/**
 * Props of {@link ViewerStage}: the images it shows, the one it shows first, the control that leaves the viewer, and
 * what it does when it is swiped to another image.
 */
interface ViewerStageProps {
  readonly close: RemixNode;
  readonly images: readonly ViewerImage[];
  readonly onShow: (index: number) => ComponentProgram;
  readonly start: number;
}

/**
 * Mixin that moves the strip a whole slide back or on for an arrow key, leaving every other key to the browser.
 */
const keySteps = (handle: Handle<ViewerStageProps>) => {
  return onEvent(handle, 'keydown', (event) => {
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
};

/**
 * Mixin that reports the image the strip shows whenever a swipe, a key or a snap brings another one into view; a
 * scroll within the same slide reports nothing.
 */
const shownReports = (handle: Handle<ViewerStageProps>) => {
  const reported = MutableRef.make(Option.none<number>());

  return onEvent(handle, 'scroll', (event) => {
    const slide = visibleSlide(event.currentTarget);

    if (Option.isNone(slide) || Equal.equals(MutableRef.get(reported), slide)) {
      return Effect.void;
    }

    return Effect.andThen(
      Effect.sync(() => {
        MutableRef.set(reported, slide);
      }),
      handle.props.onShow(slide.value),
    );
  });
};

/**
 * The full-screen viewer: one slide per image on a horizontal strip that snaps to whole slides, so a swipe, a
 * trackpad scroll, an arrow key on the focused strip or an arrow link moves to the neighbouring image; it opens at the
 * `start` image, reports every image it is moved to, and floats the control that leaves it in the top left corner.
 */
export const ViewerStage = (handle: Handle<ViewerStageProps>) => {
  const step = keySteps(handle);
  const show = shownReports(handle);

  return () => {
    const { close, images, start } = handle.props;

    return (
      <div class={styles.stage}>
        <div aria-label="Images" aria-roledescription="carousel" class={styles.strip} mix={[snapTo(start), step, show]}>
          {Array.map(images, (image, index) => {
            return <ViewerSlide image={image} key={imageKey(image)} next={Array.get(images, index + 1)} position={slidePosition(index, images.length)} previous={Array.get(images, index - 1)} />;
          })}
        </div>
        <div class={styles.close}>{close}</div>
      </div>
    );
  };
};
