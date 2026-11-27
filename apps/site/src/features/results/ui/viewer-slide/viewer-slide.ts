import type { Html } from '@effect/ui/html';
import { classNames } from '@studio/ui/lib/class-names.ts';
import { Loading } from '@studio/ui/primitives/loading/loading.ts';
import { PanZoom } from '@studio/ui/primitives/pan-zoom/pan-zoom.ts';
import { PreviewImage } from '@studio/ui/primitives/preview-image/preview-image.ts';
import { SlideIdSchema, SnapStripSlide } from '@studio/ui/primitives/snap-strip/snap-strip.ts';
import { ThinkingAura } from '@studio/ui/primitives/thinking-aura/thinking-aura.ts';
import { Match, Option } from 'effect';

import { imageState, slideId, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { previewSourceSet } from '#src/shared/lib/preview-images.ts';
import type { PreviewPriority } from '#src/shared/model/preview-priority.ts';
import { SLIDE_BACKDROP_SIZES, SLIDE_SIZES } from '#src/shared/ui/grid-sizes.ts';

import styles from '#src/features/results/ui/viewer-slide/viewer-slide.module.css';

/**
 * Props of {@link ViewerSlide}: the image it shows, whether it is a stand-in while the viewer's images load, whether
 * it is the slide on screen, where it sits among the viewer's images and how soon its picture is wanted.
 */
export interface ViewerSlideProps {
  readonly image: ViewerImage;
  readonly isPlaceholder: boolean;
  readonly isShown: boolean;
  readonly position: string;
  readonly priority: PreviewPriority;
}

/**
 * Where an image without a picture stands on its slide: still generated, or not finished, which a ready image without
 * a picture also counts as.
 */
type SlideState = 'failed' | 'generating';

/**
 * What a slide without a picture shows of one state: its title and note, over an aura of its tone.
 */
interface SlideStateView {
  readonly note: string;
  readonly title: string;
  readonly tone: 'failed' | 'thinking';
}

/**
 * What a slide without a picture shows of each state.
 */
const SLIDE_STATES: Readonly<Record<SlideState, SlideStateView>> = {
  failed: {
    note: 'The image service sent no picture.',
    title: "This image didn't finish",
    tone: 'failed',
  },
  generating: {
    note: "It shows up here once it's ready.",
    title: 'Generating',
    tone: 'thinking',
  },
};

/**
 * The state the slide of an image without a picture shows.
 */
const slideState = (image: ViewerImage): SlideState => {
  return Match.value(imageState(image)).pipe(
    Match.when('generating', (): SlideState => {
      return 'generating';
    }),
    Match.orElse((): SlideState => {
      return 'failed';
    }),
  );
};

/**
 * What fills the slide of an image that has no picture: its state, centered over a many-colored thinking aura that
 * fills the screen while it is generated, or over a red one once it did not finish; a stand-in slide shows nothing.
 */
const ViewerSlideState = <Msg>(h: Html.H<Msg>, { image, isPlaceholder }: Pick<ViewerSlideProps, 'image' | 'isPlaceholder'>) => {
  if (isPlaceholder) {
    return [];
  }

  const { note, title, tone } = SLIDE_STATES[slideState(image)];

  return [
    h.div.class(styles.placeholder).children(
      ThinkingAura(h, {
        props: {
          isScreen: true,
          tone,
        },
      }),
      h.p.children(title),
      h.span.children(note),
    ),
  ];
};

/**
 * The picture of a slide whose image has one, contained in the screen and loaded as soon as its slide is wanted, in
 * the frame that zooms and pans it in place and draws it as it is again once its slide leaves the screen.
 */
const ViewerSlideZoom = <Msg>(h: Html.H<Msg>, src: string, { image, isShown, priority }: ViewerSlideProps) => {
  return PanZoom(h, {
    props: {
      isShown,
      label: 'Zoom',
    },
    view: PreviewImage(h, {
      key: `slide-picture-${src}`,
      props: {
        alt: image.label,
        class: styles.picture,
        fallback: 'labelled',
        fallbackClass: classNames(styles.placeholder, styles.failed),
        priority,
        sizes: SLIDE_SIZES,
        src,
        srcset: previewSourceSet(src, 'detail'),
      },
    }),
  });
};

/**
 * What fills a slide: the image itself, zoomed and panned in place, or the state of a generation that has none.
 */
const ViewerSlidePicture = <Msg>(h: Html.H<Msg>, props: ViewerSlideProps) => {
  return Option.match(props.image.imageUrl, {
    onNone: () => {
      return ViewerSlideState(h, props);
    },
    onSome: (src) => {
      return [ViewerSlideZoom(h, src, props)];
    },
  });
};

/**
 * The blurred, darkened copy of a slide's image that fills the space around it: the tile's rendering, which the grid
 * already loaded.
 */
const ViewerSlideBackdrop = <Msg>(h: Html.H<Msg>, image: ViewerImage) => {
  return Option.match(image.imageUrl, {
    onNone: () => {
      return [];
    },
    onSome: (src) => {
      return [
        h.span
          .attr('aria-hidden', 'true')
          .class(styles.backdrop)
          .children(
            PreviewImage(h, {
              key: `slide-ambient-${src}`,
              props: {
                alt: '',
                class: styles.ambient,
                fallback: 'blank',
                sizes: SLIDE_BACKDROP_SIZES,
                src,
                srcset: previewSourceSet(src, 'tile'),
              },
            }),
          ),
      ];
    },
  });
};

/**
 * The title of a slide: the day its image was made, when that is known, shimmering on a stand-in. It never quotes the
 * prompt; screen readers name the slide by its label.
 */
const ViewerSlideTitle = <Msg>(h: Html.H<Msg>, { image, isPlaceholder }: Pick<ViewerSlideProps, 'image' | 'isPlaceholder'>) => {
  return h.header.class(styles.title).children(
    Option.match(image.day, {
      onNone: () => {
        return [];
      },
      onSome: (day) => {
        return [
          h.strong.children(
            Loading.Text(h, {
              props: {
                isPlaceholder,
              },
            }).children(day),
          ),
        ];
      },
    }),
  );
};

/**
 * One full-screen slide of the viewer: the image over a blurred, darkened copy of itself that fills the space around
 * it, its title above it and its position in the top right corner, as one slide of the stage's `SnapStrip`. The stage
 * holds the arrows to the neighbouring images and the control that leaves the viewer, so they stay in place while the
 * slides move.
 */
export const ViewerSlide = <Msg>(h: Html.H<Msg>, props: ViewerSlideProps) => {
  const { image, position } = props;

  return SnapStripSlide(h, {
    props: {
      id: SlideIdSchema.make(slideId(image)),
      label: `${image.label}, ${position}`,
    },
  })
    .class(styles.slide)
    .children(...ViewerSlideBackdrop(h, image), ...ViewerSlidePicture(h, props), ViewerSlideTitle(h, props), h.span.class(styles.position).children(position));
};
