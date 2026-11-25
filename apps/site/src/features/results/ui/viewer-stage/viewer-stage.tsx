import { useState } from '@studio/ui/lib/component-atoms.ts';
import { type ComponentProgram, onEvent } from '@studio/ui/lib/component-programs.ts';
import { snapTo, visibleSlide } from '@studio/ui/lib/snap-to.ts';
import { Array, Effect, Equal, Function, MutableRef, Option } from 'effect';
import { Atom } from 'effect/reactivity';
import type { Handle, RemixNode } from 'remix/component';

import { slidePriority } from '#src/features/results/model/image-priority.ts';
import { slideStep } from '#src/features/results/model/slide-keys.ts';
import { imageKey, slidePosition, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { ViewerActions } from '#src/features/results/ui/viewer-actions/viewer-actions.tsx';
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
 * Mixin that records and reports the image the strip shows whenever a swipe, a key or a snap brings another one into
 * view; a scroll within the same slide reports nothing.
 */
const shownReports = (handle: Handle<ViewerStageProps>, shown: Atom.Writable<number>) => {
  const reported = MutableRef.make(Option.none<number>());

  return onEvent(handle, 'scroll', (event) => {
    const slide = visibleSlide(event.currentTarget);

    if (Option.isNone(slide) || Equal.equals(MutableRef.get(reported), slide)) {
      return Effect.void;
    }

    return Effect.gen(function* () {
      MutableRef.set(reported, slide);
      yield* Atom.set(shown, slide.value);
      yield* handle.props.onShow(slide.value);
    });
  });
};

/**
 * The actions of the image on screen, on a glass bar fixed to the bottom of the stage, so they stay in place while
 * the slides move under them; another image gets a fresh bar, its details closed.
 */
const ViewerStageActions = (
  handle: Handle<{
    readonly image: Option.Option<ViewerImage>;
  }>,
) => {
  return () => {
    return Option.match(handle.props.image, {
      onNone: Function.constNull,
      onSome: (image) => {
        return <ViewerActions image={image} key={imageKey(image)} />;
      },
    });
  };
};

/**
 * The full-screen viewer: one slide per image on a horizontal strip that snaps to whole slides, so a swipe, a
 * trackpad scroll, an arrow key on the focused strip or an arrow link moves to the neighbouring image; it opens at the
 * `start` image, reports every image it is moved to, floats the control that leaves it in the top left corner and
 * keeps the actions of the image on screen at the bottom.
 */
export const ViewerStage = (handle: Handle<ViewerStageProps>) => {
  const shown = useState(handle, handle.props.start);
  const step = keySteps(handle);
  const show = shownReports(handle, shown.atom);

  return () => {
    const { close, images, start } = handle.props;
    const current = shown.read();

    return (
      <div class={styles.stage}>
        <div aria-label="Images" aria-roledescription="carousel" class={styles.strip} mix={[snapTo(start), step, show]}>
          {Array.map(images, (image, index) => {
            return (
              <ViewerSlide image={image} isShown={index === current} key={imageKey(image)} next={Array.get(images, index + 1)} position={slidePosition(index, images.length)} previous={Array.get(images, index - 1)} priority={slidePriority(index, current)} />
            );
          })}
        </div>
        <div class={styles.close}>{close}</div>
        <ViewerStageActions image={Array.get(images, current)} />
      </div>
    );
  };
};
