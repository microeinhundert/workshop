import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { LoadingRegion, SlideIdSchema, SnapStrip } from '@microeinhundert/studio-ui';
import { Array, Function, Option } from 'effect';

import { slidePriority } from '#src/features/results/model/image-priority.ts';
import { imageKey, slideId, slidePosition, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { ViewerSlide } from '#src/features/results/ui/viewer-slide/viewer-slide.ts';

import styles from '#src/features/results/ui/viewer-stage/viewer-stage.module.css';

/**
 * Props of {@link ViewerStage}: the images it shows, whether they are stand-ins while the page's images load, whether
 * the page fetches them again, and the position of the one on screen, which the page keeps from `onShow`.
 */
export interface ViewerStageProps {
  readonly images: readonly ViewerImage[];
  readonly isPlaceholder: boolean;
  readonly isWaiting: boolean;
  readonly shown: number;
}

/**
 * What a viewer shows of a page without images, a failed or an empty one: nothing.
 */
export const NO_VIEWER_IMAGES: Omit<ViewerStageProps, 'shown'> = {
  images: [],
  isPlaceholder: false,
  isWaiting: false,
};

/**
 * What a stage draws from: the props of its images, and whether the Details sheet of the one on screen is open, which
 * leaves the lane of the arrow that steps on.
 */
export interface ViewerStageViewProps extends ViewerStageProps {
  readonly isDetailsOpen: boolean;
}

/**
 * Options of {@link ViewerStageStrip}: the message a shown image sends, what offers to try an image that did not finish
 * again, and the stage's props.
 */
interface ViewerStageStripOptions<Msg, Retry extends View.Children<Msg>> {
  readonly onShow: (index: number) => Msg;
  readonly props: ViewerStageProps;
  readonly retry: (image: ViewerImage) => Retry;
}

/**
 * The strip of the stage: one slide per image, opened at the image shown and reporting every image it is moved to.
 */
const ViewerStageStrip = <Msg, const Retry extends View.Children<Msg>>(h: Html.H<Msg>, options: ViewerStageStripOptions<Msg, Retry>) => {
  const { images, isPlaceholder, shown } = options.props;

  return SnapStrip(h, {
    onShow: options.onShow,
    props: {
      label: 'Images',
      nextLabel: 'Next image',
      previousLabel: 'Previous image',
      shown,
      slides: Array.map(images, (image) => {
        return SlideIdSchema.make(slideId(image));
      }),
      start: shown,
    },
    view: Array.map(images, (image, index) => {
      return ViewerSlide(h, {
        props: {
          image,
          isPlaceholder,
          isShown: index === shown,
          position: slidePosition(index, images.length),
          priority: slidePriority(index, shown),
        },
        retry: index === shown ? options.retry(image) : [],
      }).key(imageKey(image));
    }),
  });
};

/**
 * Options of {@link ViewerStage}: its actions, close control, the message a shown image sends, what offers to try the
 * shown image again when it did not finish, and its props.
 */
export interface ViewerStageOptions<Msg, Actions extends View.Children<Msg>, Retry extends View.Children<Msg>> {
  readonly actions: (image: ViewerImage) => Actions;
  readonly close: View.Content<Msg>;
  readonly onShow: (index: number) => Msg;
  readonly props: ViewerStageViewProps;
  readonly retry: (image: ViewerImage) => Retry;
}

/**
 * The full-screen stage of the viewer: one slide per image on a `SnapStrip`, so a swipe, a trackpad scroll, an arrow
 * key on the focused strip or an arrow at either side moves to the neighbouring image, as the APG carousel pattern has
 * it. While its images load, the strip is busy, inert and announced as loading; while they are fetched again, it is
 * only busy, so focus stays on it; either way the control that leaves the viewer stays live. It opens at the image
 * shown, reports every image it is moved to with `onShow`, floats the control that leaves it (`close`) in the top left
 * corner and draws what `actions` gives for the image on screen over the slides, so it stays in place while they move:
 * the slot the viewer's actions and details fill, whose presses the page handles, since a save must outlive the slide
 * that asked for it.
 */
export const ViewerStage = <Msg, Actions extends View.Children<Msg>, const Retry extends View.Children<Msg>>(h: Html.H<Msg>, options: ViewerStageOptions<Msg, Actions, Retry>) => {
  const { props } = options;

  return h.div.class(styles.stage, props.isDetailsOpen && styles.detailsOpen).children(
    LoadingRegion(h, {
      props: {
        isLoading: props.isPlaceholder,
        isWaiting: props.isWaiting,
        label: 'Loading images',
      },
      view: [ViewerStageStrip(h, options)],
    }),
    h.div.class(styles.close).children(options.close),
    Option.match(Array.get(props.images, props.shown), {
      onNone: Function.constant([]),
      onSome: options.actions,
    }),
  );
};
