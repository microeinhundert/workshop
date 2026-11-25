import { ProgressiveBlur } from '@studio/ui/components/progressive-blur/progressive-blur.tsx';
import { ThinkingAura } from '@studio/ui/components/thinking-aura/thinking-aura.tsx';
import { classNames } from '@studio/ui/lib/class-names.ts';
import { panZoom } from '@studio/ui/lib/pan-zoom.tsx';
import { Function, Match, Option } from 'effect';
import type { Handle } from 'remix/component';

import { imageState, slideId, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import type { PreviewPriority } from '#src/shared/model/preview-priority.ts';
import { SLIDE_BACKDROP_SIZES, SLIDE_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

import styles from '#src/features/results/ui/viewer-slide/viewer-slide.module.css';

/**
 * Props of {@link ViewerSlide}: the image it shows, whether it is the slide on screen, where it sits among the
 * viewer's images and how soon its picture is wanted.
 */
interface ViewerSlideProps {
  readonly image: ViewerImage;
  readonly isShown: boolean;
  readonly position: string;
  readonly priority: PreviewPriority;
}

/**
 * What fills the slide of an image that is still generated: its state, centered over a many-colored thinking aura
 * that fills the screen.
 */
const ViewerSlideForming = () => {
  return () => {
    return (
      <div class={styles.placeholder}>
        <ThinkingAura screen />
        <p>Generating</p>
        <span>It shows up here once it's ready.</span>
      </div>
    );
  };
};

/**
 * What fills the slide of an image that did not finish: why, centered over a red aura that fills the screen; the bar
 * below offers its deletion.
 */
const ViewerSlideUnfinished = () => {
  return () => {
    return (
      <div class={styles.placeholder}>
        <ThinkingAura screen tone="failed" />
        <p>This image didn't finish</p>
        <span>The image service sent no picture.</span>
      </div>
    );
  };
};

/**
 * What fills the slide of an image that has no picture: that it is still generated, or that it did not finish.
 */
const ViewerSlideState = (
  handle: Handle<{
    readonly image: ViewerImage;
  }>,
) => {
  return () => {
    return Match.value(imageState(handle.props.image)).pipe(
      Match.when('generating', () => {
        return <ViewerSlideForming />;
      }),
      Match.orElse(() => {
        return <ViewerSlideUnfinished />;
      }),
    );
  };
};

/**
 * What fills a slide: the image itself, contained in the screen, loaded as soon as its slide is wanted and zoomed and
 * panned in place, drawn as it is again once its slide leaves the screen; or the state of a generation that has none.
 */
const ViewerSlidePicture = (handle: Handle<Pick<ViewerSlideProps, 'image' | 'isShown' | 'priority'>>) => {
  return () => {
    const { image, isShown, priority } = handle.props;

    if (Option.isNone(image.imageUrl)) {
      return <ViewerSlideState image={image} />;
    }

    return (
      <span class={styles.zoom} mix={panZoom(isShown)}>
        <PreviewImage alt={image.label} class={styles.picture} fallback="labelled" fallbackClass={classNames(styles.placeholder, styles.failed)} priority={priority} sizes={SLIDE_SIZES} src={image.imageUrl.value} view="detail" />
      </span>
    );
  };
};

/**
 * The blurred, darkened copy of a slide's image that fills the space around it: the tile's rendering, which the grid
 * already loaded.
 */
const ViewerSlideBackdrop = (
  handle: Handle<{
    readonly image: ViewerImage;
  }>,
) => {
  return () => {
    return Option.match(handle.props.image.imageUrl, {
      onNone: Function.constNull,
      onSome: (url) => {
        return (
          <span aria-hidden="true" class={styles.backdrop}>
            <PreviewImage alt="" class={styles.ambient} fallback="blank" sizes={SLIDE_BACKDROP_SIZES} src={url} view="tile" />
          </span>
        );
      },
    });
  };
};

/**
 * The title of a slide: the day its image was made, when that is known. It never quotes the prompt; screen readers
 * name the slide by its label.
 */
const ViewerSlideTitle = (
  handle: Handle<{
    readonly image: ViewerImage;
  }>,
) => {
  return () => {
    const { image } = handle.props;

    return (
      <header class={styles.title}>
        {Option.match(image.day, {
          onNone: Function.constNull,
          onSome: (day) => {
            return <strong>{day}</strong>;
          },
        })}
      </header>
    );
  };
};

/**
 * One full-screen slide of the viewer: the image over a blurred, darkened copy of itself that fills the space around
 * it, its title above it and its position in the top right corner. The viewer's stage holds the arrows to the
 * neighbouring images and the actions of the slide on screen, so they stay in place while the slides move.
 */
export const ViewerSlide = (handle: Handle<ViewerSlideProps>) => {
  return () => {
    const { image, isShown, position, priority } = handle.props;

    return (
      <section aria-label={`${image.label}, ${position}`} aria-roledescription="slide" class={styles.slide} id={slideId(image)}>
        <ViewerSlideBackdrop image={image} />
        <ViewerSlidePicture image={image} isShown={isShown} priority={priority} />
        <ProgressiveBlur class={styles.blur} tone="dense" />
        <ViewerSlideTitle image={image} />
        <span class={styles.position}>{position}</span>
      </section>
    );
  };
};
