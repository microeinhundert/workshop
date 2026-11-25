import { ChevronLeftIcon } from '@studio/icons/chevron-left.tsx';
import { ChevronRightIcon } from '@studio/icons/chevron-right.tsx';
import { ThinkingAura } from '@studio/ui/components/thinking-aura/thinking-aura.tsx';
import { classNames } from '@studio/ui/lib/class-names.ts';
import { onEvent, preventDefault } from '@studio/ui/lib/component-programs.ts';
import { panZoom } from '@studio/ui/lib/pan-zoom.tsx';
import { Effect, Function, Match, Option } from 'effect';
import type { Handle } from 'remix/component';

import { imageState, slideId, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import type { PreviewPriority } from '#src/shared/model/preview-priority.ts';
import { IMAGE_TILE_SIZES, SLIDE_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

import styles from '#src/features/results/ui/viewer-slide/viewer-slide.module.css';

/**
 * Props of {@link ViewerSlide}: the image it shows, whether it is the slide on screen, where it sits among the
 * viewer's images, the images beside it and how soon its picture is wanted.
 */
interface ViewerSlideProps {
  readonly image: ViewerImage;
  readonly isShown: boolean;
  readonly next: Option.Option<ViewerImage>;
  readonly position: string;
  readonly previous: Option.Option<ViewerImage>;
  readonly priority: PreviewPriority;
}

/**
 * Props of {@link ViewerSlideArrow}: the image the arrow leads to, if any, and which way it points.
 */
interface ViewerSlideArrowProps {
  readonly direction: 'next' | 'previous';
  readonly target: Option.Option<ViewerImage>;
}

/**
 * The chevron icons of the arrows, by direction.
 */
const CHEVRONS = {
  next: ChevronRightIcon,
  previous: ChevronLeftIcon,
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
    const Chevron = CHEVRONS[direction];

    return Option.match(target, {
      onNone: Function.constNull,
      onSome: (image) => {
        return (
          <a aria-label={ARROW_LABELS[direction]} class={styles[direction]} href={`#${slideId(image)}`} mix={scroll}>
            <Chevron />
          </a>
        );
      },
    });
  };
};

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
        <span>It appears here the moment it is ready.</span>
      </div>
    );
  };
};

/**
 * What fills the slide of an image that did not finish: why and what to do, centered over a red aura that fills the
 * screen.
 */
const ViewerSlideUnfinished = () => {
  return () => {
    return (
      <div class={styles.placeholder}>
        <ThinkingAura screen tone="failed" />
        <p>This image didn't finish</p>
        <span>The image service returned no picture. You can delete it.</span>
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
            <PreviewImage alt="" class={styles.ambient} fallback="blank" sizes={IMAGE_TILE_SIZES} src={url} view="tile" />
          </span>
        );
      },
    });
  };
};

/**
 * The title of a slide: the day its image was made, when that is known, and beside it, on screens wide enough to
 * leave the corner free, its position. It never quotes the prompt; screen readers name the slide by its label.
 */
const ViewerSlideTitle = (
  handle: Handle<{
    readonly image: ViewerImage;
    readonly position: string;
  }>,
) => {
  return () => {
    const { image, position } = handle.props;

    return (
      <header class={styles.title}>
        {Option.match(image.day, {
          onNone: Function.constNull,
          onSome: (day) => {
            return <strong>{day}</strong>;
          },
        })}
        <span>{position}</span>
      </header>
    );
  };
};

/**
 * One full-screen slide of the viewer: the image over a blurred, darkened copy of itself that fills the space around
 * it, its title above it, its position in the corner on a phone, and arrows to its neighbours. The viewer's stage
 * holds the actions of the slide on screen, so they stay in place while the slides move.
 */
export const ViewerSlide = (handle: Handle<ViewerSlideProps>) => {
  return () => {
    const { image, isShown, next, position, previous, priority } = handle.props;

    return (
      <section aria-label={`${image.label}, ${position}`} aria-roledescription="slide" class={styles.slide} id={slideId(image)}>
        <ViewerSlideBackdrop image={image} />
        <ViewerSlidePicture image={image} isShown={isShown} priority={priority} />
        <ViewerSlideTitle image={image} position={position} />
        <span class={styles.position}>{position}</span>
        <ViewerSlideArrow direction="previous" target={previous} />
        <ViewerSlideArrow direction="next" target={next} />
      </section>
    );
  };
};
