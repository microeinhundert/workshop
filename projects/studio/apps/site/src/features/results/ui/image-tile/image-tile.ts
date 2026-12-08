import { Component, Mount } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { StarIcon } from '@microeinhundert/studio-icons/shared/ui/star.ts';
import { IMAGE_SHEEN } from '@microeinhundert/studio-ui/shared/ui/loading/loading.ts';
import { type Enter, Motion } from '@microeinhundert/studio-ui/shared/ui/motion/motion.ts';
import { PreviewImage } from '@microeinhundert/studio-ui/shared/ui/preview-image/preview-image.ts';
import { ThinkingAura } from '@microeinhundert/studio-ui/shared/ui/thinking-aura/thinking-aura.ts';
import { Function, Match, Option, pipe, Predicate } from 'effect';

import { isFavorite } from '#src/features/generations/model/favorite-display.ts';
import { FAILED_TEXT, GENERATING_TEXT, imageKey, imageState, imageTileName, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { VIEWER_ID } from '#src/features/results/ui/image-viewer/viewer-id.ts';
import { previewSourceSet } from '#src/shared/lib/preview-images.ts';
import type { PreviewPriority } from '#src/shared/model/preview-priority.ts';

import styles from '#src/features/results/ui/image-tile/image-tile.module.css';

/**
 * Props of {@link ImageTile}: how it enters, the image, its place in the grid, how eagerly its preview loads, whether
 * the viewer over the grid gives focus back to it as it closes and the widths the grid draws it at.
 */
export interface ImageTileProps {
  readonly enter: Enter;
  readonly image: ViewerImage;
  readonly index: number;
  readonly priority: PreviewPriority;
  /**
   * Whether the viewer over the grid gives focus back to it as it closes.
   */
  readonly returnsFocus: boolean;
  readonly sizes: string;
}

/**
 * Options of {@link ImageTile}: the message opening the image and its props.
 */
export interface ImageTileOptions<Msg> {
  readonly onOpen: Msg;
  readonly props: ImageTileProps;
}

/**
 * Options of {@link ImageTileContent}.
 */
interface ImageTileContentOptions {
  /**
   * The props of the tile.
   */
  readonly props: ImageTileProps;
}

/**
 * Options of {@link ImageTileState}.
 */
interface ImageTileStateOptions {
  /**
   * The image.
   */
  readonly props: ViewerImage;
}

/**
 * Options of {@link ImageTileTarget}.
 */
interface ImageTileTargetOptions<Msg> {
  /**
   * The message opening the image.
   */
  readonly onOpen: Msg;
  /**
   * The image.
   */
  readonly props: ViewerImage;
}

/**
 * Whether the click is of the primary button.
 */
const isPrimaryButton: Predicate.Predicate<Html.PointerPayload> = ({ button }) => {
  return button === 0;
};

/**
 * Whether the Alt key was held during the click.
 */
const hasAlt: Predicate.Predicate<Html.PointerPayload> = ({ alt }) => {
  return alt;
};

/**
 * Whether the Ctrl key was held during the click.
 */
const hasCtrl: Predicate.Predicate<Html.PointerPayload> = ({ ctrl }) => {
  return ctrl;
};

/**
 * Whether the Meta key was held during the click.
 */
const hasMeta: Predicate.Predicate<Html.PointerPayload> = ({ meta }) => {
  return meta;
};

/**
 * Whether the Shift key was held during the click.
 */
const hasShift: Predicate.Predicate<Html.PointerPayload> = ({ shift }) => {
  return shift;
};

/**
 * Whether a click on the tile is a plain primary click, which opens the viewer in place; any other click on a linked
 * tile keeps the browser's own handling, such as opening the image's page in a new tab.
 */
const isPlainClick: Predicate.Predicate<Html.PointerPayload> = pipe(isPrimaryButton, Predicate.and(Predicate.not(hasAlt)), Predicate.and(Predicate.not(hasCtrl)), Predicate.and(Predicate.not(hasMeta)), Predicate.and(Predicate.not(hasShift)));

/**
 * The overlay of an image still generating or one that did not finish; a ready image has none.
 */
const ImageTileState = <Msg>(h: Html.H<Msg>, options: ImageTileStateOptions) => {
  return Match.value(imageState(options.props)).pipe(
    Match.when('ready', Function.constant([])),
    Match.when('generating', () => {
      return [h.span.class(styles.state).children(ThinkingAura(h), h.span.class(styles.stateText).children(GENERATING_TEXT))];
    }),
    Match.when('failed', () => {
      return [h.span.class(styles.state, styles.failed).children(h.span.class(styles.stateText).children(FAILED_TEXT))];
    }),
    Match.exhaustive,
  );
};

/**
 * What the tile shows: the image's preview, its state overlay and, on a favorite, the star. A preview that could not be
 * loaded shows the crossed-out picture unlabelled, since the tile is named by its own label.
 */
const ImageTileContent = <Msg>(h: Html.H<Msg>, options: ImageTileContentOptions) => {
  const { props } = options;
  const { image } = props;

  const picture = Option.match(image.imageUrl, {
    onNone: Function.constant([]),
    onSome: (src) => {
      return [
        PreviewImage(h, {
          key: `tile-${src}`,
          props: {
            alt: '',
            class: styles.picture,
            fallback: 'icon',
            priority: props.priority,
            sizes: props.sizes,
            src,
            srcset: previewSourceSet(src, 'tile'),
          },
        }),
      ];
    },
  });

  return [
    ...picture,
    ...ImageTileState(h, {
      props: image,
    }),
    ...(isFavorite(image.favorite) ? [h.span.class(styles.star).children(StarIcon(h))] : []),
  ];
};

/**
 * The element the tile is: a link to the image's page when it has one, which a plain click opens in place, and
 * otherwise a button opening it.
 */
const ImageTileTarget = <Msg>(h: Html.H<Msg>, options: ImageTileTargetOptions<Msg>) => {
  const { onOpen } = options;

  return Option.match(options.props.viewUrl, {
    onNone: () => {
      return h.button.attr('type', 'button').on('click', onOpen);
    },
    onSome: (href) => {
      return h.a.attr('href', href).on(
        'click',
        (click) => {
          return Option.some(onOpen).pipe(
            Option.filter(() => {
              return isPlainClick(click);
            }),
            Option.getOrUndefined,
          );
        },
        {
          preventDefault: true,
        },
      );
    },
  });
};

/**
 * One image of a grid as a tile: its preview, with an overlay while it generates or once it failed and a star on a
 * favorite, named after the image and marked with its state. It enters as `enter` says, glides to its new place
 * when the grid reflows and carries a view transition name of its own (`image-<imageKey>`), so a page that swaps its
 * listing under a view transition fades out only the images that left.
 */
export const ImageTile = <Msg>(h: Html.H<Msg>, options: ImageTileOptions<Msg>) => {
  const { props } = options;
  const { image } = props;

  return ImageTileTarget(h, {
    onOpen: options.onOpen,
    props: image,
  })
    .key(imageKey(image))
    .attrs({
      'aria-label': imageTileName(image, props.index + 1),
      'data-final-focus': props.returnsFocus ? VIEWER_ID : undefined,
      'data-state': imageState(image),
    })
    .class(styles.tile, imageState(image) === 'ready' && IMAGE_SHEEN)
    .style({
      viewTransitionName: `image-${imageKey(image)}`,
    })
    .onMount(
      Motion.Animate({
        enter: props.enter,
        isLeaving: false,
        layout: String(props.index),
      }).pipe(
        Mount.map(() => {
          return Component.noop;
        }),
      ),
    )
    .children(ImageTileContent(h, options));
};
