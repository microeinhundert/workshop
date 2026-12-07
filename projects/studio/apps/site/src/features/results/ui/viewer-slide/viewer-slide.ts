import { Html } from '@effect/ui/html';
import { LookupTable } from '@microeinhundert/effect-kit';
import { AmbientBackdrop } from '@microeinhundert/studio-ui/shared/ui/ambient-backdrop/ambient-backdrop.ts';
import { LoadingText } from '@microeinhundert/studio-ui/shared/ui/loading/loading.ts';
import { PanZoom } from '@microeinhundert/studio-ui/shared/ui/pan-zoom/pan-zoom.ts';
import { PreviewImage } from '@microeinhundert/studio-ui/shared/ui/preview-image/preview-image.ts';
import { SlideIdSchema, SnapStripSlide } from '@microeinhundert/studio-ui/shared/ui/snap-strip/snap-strip.ts';
import { ThinkingAura } from '@microeinhundert/studio-ui/shared/ui/thinking-aura/thinking-aura.ts';
import { ViewerPosition } from '@microeinhundert/studio-ui/shared/ui/viewer-position/viewer-position.ts';
import { ViewerTitle } from '@microeinhundert/studio-ui/shared/ui/viewer-title/viewer-title.ts';
import { Function, Option } from 'effect';

import { imageState, slideId, type ViewerImage, type ViewerImageState } from '#src/features/results/model/viewer-image.ts';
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
  readonly position: Option.Option<string>;
  readonly priority: PreviewPriority;
}

/**
 * Options of {@link ViewerSlide} and of the parts that draw from its props.
 */
export interface ViewerSlideOptions {
  /**
   * The props of the slide.
   */
  readonly props: ViewerSlideProps;
}

/**
 * Props of {@link ViewerSlideZoom}: the slide's, and the address of its picture.
 */
interface ViewerSlideZoomProps extends ViewerSlideProps {
  readonly src: string;
}

/**
 * Options of {@link ViewerSlideZoom}.
 */
interface ViewerSlideZoomOptions {
  /**
   * The props of the zoom.
   */
  readonly props: ViewerSlideZoomProps;
}

/**
 * Options of {@link ViewerSlideBackdrop}.
 */
interface ViewerSlideBackdropOptions {
  /**
   * The image.
   */
  readonly props: ViewerImage;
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
const SLIDE_STATES = LookupTable.make<SlideState, SlideStateView>({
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
});

/**
 * The state the slide of an image without a picture shows for each state of its image: a ready image whose picture is
 * missing shows as one that did not finish.
 */
const IMAGE_SLIDE_STATES = LookupTable.make<ViewerImageState, SlideState>({
  failed: 'failed',
  generating: 'generating',
  ready: 'failed',
});

/**
 * The state the slide of an image without a picture shows.
 */
const slideState = (image: ViewerImage) => {
  return IMAGE_SLIDE_STATES.get(imageState(image));
};

/**
 * What fills the slide of an image that has no picture: its state, centered over a many-colored thinking aura that
 * fills the screen while it is generated, or over a red one once it did not finish; a stand-in slide shows nothing.
 */
const ViewerSlideState = <Msg>(h: Html.H<Msg>, options: ViewerSlideOptions) => {
  const { image, isPlaceholder } = options.props;

  if (isPlaceholder) {
    return [];
  }

  const { note, title, tone } = SLIDE_STATES.get(slideState(image));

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
const ViewerSlideZoom = <Msg>(h: Html.H<Msg>, options: ViewerSlideZoomOptions) => {
  const { image, isShown, priority, src } = options.props;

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
        fallbackClass: Html.classNames(styles.placeholder, styles.failed),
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
const ViewerSlidePicture = <Msg>(h: Html.H<Msg>, options: ViewerSlideOptions) => {
  return Option.match(options.props.image.imageUrl, {
    onNone: () => {
      return ViewerSlideState(h, options);
    },
    onSome: (src) => {
      return [
        ViewerSlideZoom(h, {
          props: {
            ...options.props,
            src,
          },
        }),
      ];
    },
  });
};

/**
 * The blurred, darkened copy of a slide's image that fills the space around it: the tile's rendering, which the grid
 * already loaded.
 */
const ViewerSlideBackdrop = <Msg>(h: Html.H<Msg>, options: ViewerSlideBackdropOptions) => {
  return Option.match(options.props.imageUrl, {
    onNone: Function.constant([]),
    onSome: (src) => {
      return [
        AmbientBackdrop(h, {
          props: {
            sizes: SLIDE_BACKDROP_SIZES,
            src,
            srcset: previewSourceSet(src, 'tile'),
          },
        }),
      ];
    },
  });
};

/**
 * The title of a slide: the day its image was made, when that is known, shimmering on a stand-in. It never quotes the
 * prompt; screen readers name the slide by its label.
 */
const ViewerSlideTitle = <Msg>(h: Html.H<Msg>, options: ViewerSlideOptions) => {
  const { image, isPlaceholder } = options.props;

  return ViewerTitle(h, {
    view: Option.match(image.day, {
      onNone: Function.constant([]),
      onSome: (day) => {
        return [
          h.strong.children(
            LoadingText(h, {
              props: {
                isPlaceholder,
              },
            }).children(day),
          ),
          ...Option.match(image.group, {
            onNone: Function.constant([]),
            onSome: (href) => {
              return [h.a.attr('href', href).children('Part of a group')];
            },
          }),
        ];
      },
    }),
  });
};

/**
 * The name of a slide: its image's label, and where it sits among the viewer's images when there is more than one.
 */
const slideLabel = (image: ViewerImage, position: Option.Option<string>) => {
  return Option.match(position, {
    onNone: Function.constant(image.label),
    onSome: (place) => {
      return `${image.label}, ${place}`;
    },
  });
};

/**
 * Options of {@link ViewerSlidePosition}.
 */
interface ViewerSlidePositionOptions {
  /**
   * Where the slide sits among the viewer's images, none for the only slide.
   */
  readonly props: Option.Option<string>;
}

/**
 * The position of a slide in the top right corner, none for the only slide.
 */
const ViewerSlidePosition = <Msg>(h: Html.H<Msg>, options: ViewerSlidePositionOptions) => {
  return Option.match(options.props, {
    onNone: Function.constant([]),
    onSome: (place) => {
      return [
        ViewerPosition(h, {
          props: place,
        }),
      ];
    },
  });
};

/**
 * One full-screen slide of the viewer: the image over a blurred, darkened copy of itself that fills the space around
 * it, its title above it and its position in the top right corner, as one slide of the stage's `SnapStrip`. The stage
 * holds the arrows to the neighbouring images and the control that leaves the viewer, so they stay in place while the
 * slides move.
 */
export const ViewerSlide = <Msg>(h: Html.H<Msg>, options: ViewerSlideOptions) => {
  const { image, position } = options.props;

  return SnapStripSlide(h, {
    props: {
      id: SlideIdSchema.make(slideId(image)),
      label: slideLabel(image, position),
    },
  })
    .class(styles.slide)
    .children(
      ...ViewerSlideBackdrop(h, {
        props: image,
      }),
      ...ViewerSlidePicture(h, options),
      ViewerSlideTitle(h, options),
      ...ViewerSlidePosition(h, {
        props: position,
      }),
    );
};
