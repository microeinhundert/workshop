import { classNames } from '@studio/ui/lib/class-names.ts';
import { useLoadFailure } from '@studio/ui/lib/load-failure.ts';
import { Function, Match } from 'effect';
import type { Handle, Props, RemixNode } from 'remix/component';

import { previewSourceSet } from '#src/shared/lib/preview-images.ts';
import { type PreviewLayout, previewSizes } from '#src/shared/ui/preview-sizes.ts';

import styles from '#src/shared/ui/preview-image/preview-image.module.css';

/**
 * Props of {@link PreviewImage}: its layout variant, its alternative text, the presented preview URL, if there is an
 * image yet, and what to show in its place until there is one.
 */
type PreviewImageProps = PreviewLayout & {
  readonly alt: string;
  readonly placeholder?: RemixNode;
  readonly src: string | undefined;
};

/**
 * What each variant shows when its preview failed to load or has no image and nothing explains why: group members and
 * results can still be downloaded in full.
 */
const UNAVAILABLE_NOTES = {
  detail: 'Preview unavailable. You can still download the original.',
  gallery: 'Preview unavailable',
  result: 'Preview unavailable. You can still download the original.',
};

/**
 * The preview renditions each variant's `srcset` offers: the gallery's smaller set, or every detail width.
 */
const SOURCE_VIEWS = {
  detail: 'detail',
  gallery: 'gallery',
  result: 'detail',
};

/**
 * The class of each variant's frame, shaping it to its layout: gallery cards and group members are tiles of a fixed
 * aspect ratio; the result is a bordered stage around the image.
 */
const FRAME_CLASSES = {
  detail: styles.tile,
  gallery: styles.tile,
  result: styles.stage,
};

/**
 * The class of each variant's image, sizing it to its layout: a tile contains the whole image; the result shows it
 * at its native aspect ratio, capped by its width and the viewport.
 */
const IMAGE_CLASSES = {
  detail: styles.contained,
  gallery: styles.contained,
  result: styles.result,
};

/**
 * The class of each variant's fallback text: a gallery card centres it under a symbol; group members and results set
 * it as a plain note.
 */
const FALLBACK_CLASSES = {
  detail: styles.note,
  gallery: styles.symbolNote,
  result: styles.note,
};

/**
 * The attributes that decide how a preview image loads and is sized.
 */
type LoadingAttributes = Pick<Props<'img'>, 'decoding' | 'fetchpriority' | 'height' | 'loading' | 'style' | 'width'>;

/**
 * How gallery and group images load: lazily, as they scroll into view.
 */
const LAZY_LOADING: LoadingAttributes = {
  decoding: 'async',
  loading: 'lazy',
};

/**
 * How each variant's image loads and is sized: gallery and group images load lazily as they scroll into view; the
 * result loads first and reserves its native size and aspect ratio through `--image-aspect` and `--image-width`.
 */
const loadingAttributes = (layout: PreviewLayout) => {
  return Match.value(layout).pipe(
    Match.discriminatorsExhaustive('variant')({
      detail: Function.constant(LAZY_LOADING),
      gallery: Function.constant(LAZY_LOADING),
      result: ({ height, width }): LoadingAttributes => {
        return {
          fetchpriority: 'high',
          height,
          style: {
            '--image-aspect': (width / height).toFixed(6),
            '--image-width': `${width}px`,
          },
          width,
        };
      },
    }),
  );
};

/**
 * The frame every preview is laid out in, shaped for its variant: it clips its content and backs it with the media
 * color, which shows until the image loads and behind a fallback note.
 */
export const PreviewImageFrame = (
  handle: Handle<{
    readonly children: RemixNode;
    readonly variant: PreviewLayout['variant'];
  }>,
) => {
  return () => {
    return <div class={classNames(styles.frame, FRAME_CLASSES[handle.props.variant])}>{handle.props.children}</div>;
  };
};

/**
 * The text a preview shows in its frame in place of its image, styled for its variant.
 */
export const PreviewImageFallback = (
  handle: Handle<{
    readonly children: RemixNode;
    readonly variant: PreviewLayout['variant'];
  }>,
) => {
  return () => {
    return (
      <PreviewImageFrame variant={handle.props.variant}>
        <span class={FALLBACK_CLASSES[handle.props.variant]}>{handle.props.children}</span>
      </PreviewImageFrame>
    );
  };
};

/**
 * A preview image in one of Studio's layouts, with the responsive `srcset` and `sizes` of its variant; until there is
 * an image it shows the placeholder, and a failed load is tried again a few times before it explains that the preview is unavailable. Every
 * variant lays its image over a blurred copy of it, which loads the same rendition and fills the frame around the image
 * whatever its aspect ratio.
 */
export const PreviewImage = (handle: Handle<PreviewImageProps>) => {
  const { failed, markFailed, retrying } = useLoadFailure(handle);

  return () => {
    const { props } = handle;
    const unavailable = UNAVAILABLE_NOTES[props.variant];

    if (failed()) {
      return <PreviewImageFallback variant={props.variant}>{unavailable}</PreviewImageFallback>;
    }

    if (retrying()) {
      return <PreviewImageFrame variant={props.variant}>{null}</PreviewImageFrame>;
    }

    if (props.src === undefined) {
      return <PreviewImageFallback variant={props.variant}>{props.placeholder ?? unavailable}</PreviewImageFallback>;
    }

    const sources = {
      sizes: previewSizes(props),
      src: props.src,
      srcset: previewSourceSet(props.src, SOURCE_VIEWS[props.variant]),
    };

    return (
      <PreviewImageFrame variant={props.variant}>
        <img {...LAZY_LOADING} {...sources} alt="" aria-hidden="true" class={styles.backdrop} />
        <img {...loadingAttributes(props)} {...sources} alt={props.alt} class={IMAGE_CLASSES[props.variant]} mix={markFailed} />
      </PreviewImageFrame>
    );
  };
};
