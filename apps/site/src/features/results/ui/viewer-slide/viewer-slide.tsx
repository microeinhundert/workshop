import { ThinkingAura } from '@studio/ui/components/thinking-aura/thinking-aura.tsx';
import { classNames } from '@studio/ui/lib/class-names.ts';
import { onEvent, preventDefault } from '@studio/ui/lib/component-programs.ts';
import { Effect, Function, Match, Option } from 'effect';
import type { Handle } from 'remix/component';

import { imageState, slideId, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { ViewerActions } from '#src/features/results/ui/viewer-actions/viewer-actions.tsx';
import { IMAGE_TILE_SIZES, SLIDE_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

import styles from '#src/features/results/ui/viewer-slide/viewer-slide.module.css';

/**
 * Props of {@link ViewerSlide}: the image it shows, where it sits among the viewer's images and the images beside it.
 */
interface ViewerSlideProps {
  readonly image: ViewerImage;
  readonly next: Option.Option<ViewerImage>;
  readonly position: string;
  readonly previous: Option.Option<ViewerImage>;
}

/**
 * Props of {@link ViewerSlideArrow}: the image the arrow leads to, if any, and which way it points.
 */
interface ViewerSlideArrowProps {
  readonly direction: 'next' | 'previous';
  readonly target: Option.Option<ViewerImage>;
}

/**
 * The paths of the arrows' chevrons, by direction.
 */
const CHEVRONS = {
  next: 'M9 5l7 7-7 7',
  previous: 'M15 5l-7 7 7 7',
};

/**
 * The labels of the arrows, by direction.
 */
const ARROW_LABELS = {
  next: 'Next image',
  previous: 'Previous image',
};

/**
 * How an arrow brings its neighbour into view: gliding the strip sideways only.
 */
const NEIGHBOUR_SCROLL: ScrollIntoViewOptions = {
  behavior: 'smooth',
  block: 'nearest',
  inline: 'start',
};

/**
 * Scrolls the viewer to an arrow's neighbour in place of following the arrow's link, so stepping through the images
 * leaves the history and the address the viewer shows untouched.
 */
const neighbourScroll = (handle: Handle<ViewerSlideArrowProps>) => {
  return onEvent<HTMLAnchorElement, 'click'>(handle, 'click', (event) => {
    const page = event.currentTarget.ownerDocument;

    return Effect.andThen(
      preventDefault(event),
      Option.match(handle.props.target, {
        onNone: () => {
          return Effect.void;
        },
        onSome: (image) => {
          return Effect.sync(() => {
            page.querySelector(`#${slideId(image)}`)?.scrollIntoView(NEIGHBOUR_SCROLL);
          });
        },
      }),
    );
  });
};

/**
 * The round glass arrow beside a slide that scrolls the viewer to its neighbour, shown on screens with a pointer: a
 * link to the neighbour's slide that, once the page runs, scrolls there in place.
 */
export const ViewerSlideArrow = (handle: Handle<ViewerSlideArrowProps>) => {
  const scroll = neighbourScroll(handle);

  return () => {
    const { direction, target } = handle.props;

    return Option.match(target, {
      onNone: Function.constNull,
      onSome: (image) => {
        return (
          <a aria-label={ARROW_LABELS[direction]} class={styles[direction]} href={`#${slideId(image)}`} mix={scroll}>
            <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" viewBox="0 0 24 24">
              <path d={CHEVRONS[direction]} />
            </svg>
          </a>
        );
      },
    });
  };
};

/**
 * What fills the slide of an image that is still generated: its state, centered over a many-colored thinking aura.
 */
export const ViewerSlideForming = () => {
  return () => {
    return (
      <div class={styles.placeholder}>
        <ThinkingAura />
        <p>Generating</p>
        <span>It appears here the moment it is ready.</span>
      </div>
    );
  };
};

/**
 * What fills the slide of an image that did not finish: why and what to do, centered on a dim red ground.
 */
export const ViewerSlideUnfinished = () => {
  return () => {
    return (
      <div class={classNames(styles.placeholder, styles.failed)}>
        <p>This image didn't finish</p>
        <span>The image service returned no picture. You can delete it.</span>
      </div>
    );
  };
};

/**
 * What fills a slide: the image itself, contained in the screen, or the state of a generation that has none.
 */
export const ViewerSlidePicture = (
  handle: Handle<{
    readonly image: ViewerImage;
  }>,
) => {
  return () => {
    const { image } = handle.props;

    if (Option.isSome(image.imageUrl)) {
      return <PreviewImage alt={image.caption} class={styles.picture} fallback="labelled" fallbackClass={classNames(styles.placeholder, styles.failed)} sizes={SLIDE_SIZES} src={image.imageUrl.value} view="detail" />;
    }

    return Match.value(imageState(image)).pipe(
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
 * One full-screen slide of the viewer: the image over a blurred, darkened copy of itself that fills the space around
 * it (the tile's rendering, which the grid already loaded), its caption and position on a glass pill above, its
 * actions on a glass bar below, and arrows to its neighbours.
 */
export const ViewerSlide = (handle: Handle<ViewerSlideProps>) => {
  return () => {
    const { image, next, position, previous } = handle.props;

    return (
      <section aria-label={`${image.caption}, ${position}`} aria-roledescription="slide" class={styles.slide} id={slideId(image)}>
        {Option.match(image.imageUrl, {
          onNone: Function.constNull,
          onSome: (url) => {
            return (
              <span aria-hidden="true" class={styles.backdrop}>
                <PreviewImage alt="" class={styles.ambient} fallback="blank" sizes={IMAGE_TILE_SIZES} src={url} view="tile" />
              </span>
            );
          },
        })}
        <ViewerSlidePicture image={image} />
        <header class={styles.title}>
          <strong>{image.caption}</strong>
          <span>{Option.getOrElse(image.day, Function.constant(position))}</span>
        </header>
        <span class={styles.position}>{position}</span>
        <ViewerSlideArrow direction="previous" target={previous} />
        <ViewerSlideArrow direction="next" target={next} />
        <ViewerActions image={image} />
      </section>
    );
  };
};
