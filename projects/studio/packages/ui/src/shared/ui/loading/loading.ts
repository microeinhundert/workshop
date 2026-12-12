import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';

import { VISUALLY_HIDDEN } from '#src/shared/ui/visually-hidden/visually-hidden.ts';

import styles from '#src/shared/ui/loading/loading.module.css';

/**
 * The class of a frame that holds an image while it loads, such as a gallery tile: it shows the loading sweep over its
 * whole box until an image is inside it. The frame is positioned and clips its content.
 */
export const IMAGE_SHEEN = styles.sheen;

/**
 * Props of {@link LoadingRegion}: whether its content is still loading, drawn from stand-in values, what loads, which
 * the region announces once while it loads, such as `Loading images`, and, optionally, whether content already loaded
 * is being fetched again.
 */
export interface RegionProps {
  readonly isLoading: boolean;
  /**
   * Whether content already loaded is being fetched again, as on every refetch after an invalidation or a change of
   * page.
   */
  readonly isWaiting?: boolean;
  readonly label: string;
}

/**
 * Props of a leaf ({@link LoadingText}, {@link LoadingImage}, {@link LoadingAvatar}, {@link LoadingIcon}): whether it
 * shows a stand-in.
 */
export interface LeafProps {
  readonly isPlaceholder: boolean;
}

/**
 * Props of {@link LoadingImage}: whether it shows a stand-in, and the image it shows once loaded with its description.
 */
export interface ImageProps extends LeafProps {
  readonly alt: string;
  readonly src: string;
}

/**
 * Options of {@link LoadingRegion}.
 */
interface RegionOptions<Msg, Content extends View.Children<Msg>> {
  /**
   * The props of the region.
   */
  readonly props: RegionProps;
  /**
   * The content of the region.
   */
  readonly view: Content;
}

/**
 * Content that loads, drawn in its loaded form from stand-in values (`Placeholder.make`, shown through
 * `Placeholder.of`) while it loads, so nothing moves when it arrives. While it loads, the region is busy (`aria-busy`),
 * its content is inert, so nothing in it can be focused or pressed, and its one polite status announces the label; once
 * loaded, the status is empty and the content is live. While loaded content is fetched again (`isWaiting`), the region
 * is only busy: its content stays live, so focus stays where it is and a press still reaches it, and nothing is
 * announced. The caller chains the class that lays the content out: the content's own box passes layout through to it.
 */
export const LoadingRegion = <Msg, Content extends View.Children<Msg>>(h: Html.H<Msg>, options: RegionOptions<Msg, Content>) => {
  const { isLoading, isWaiting, label } = options.props;

  return h.div.attr('aria-busy', isLoading || isWaiting === true ? 'true' : undefined).children(
    h.div
      .attr('inert', isLoading ? '' : undefined)
      .class(styles.content)
      .children(options.view),
    h.output.class(VISUALLY_HIDDEN).children(isLoading ? label : ''),
  );
};

/**
 * The attributes of a leaf that shows a stand-in: hidden from assistive technology, since the region announces what
 * loads, and marked `data-placeholder`.
 */
const placeholderAttributes = (props: LeafProps) => {
  return {
    'aria-hidden': props.isPlaceholder ? 'true' : undefined,
    'data-placeholder': props.isPlaceholder ? '' : undefined,
  };
};

/**
 * Options of {@link LoadingText}.
 */
interface TextOptions {
  /**
   * The props of the text.
   */
  readonly props: LeafProps;
}

/**
 * A run of text that may be a stand-in: the caller chains the text, a stand-in's of typical length, which keeps its
 * size but is drawn as a shimmering bar.
 */
export const LoadingText = <Msg>(h: Html.H<Msg>, options: TextOptions) => {
  return h.span.attrs(placeholderAttributes(options.props)).class(styles.text, options.props.isPlaceholder && styles.placeholder);
};

/**
 * Options of {@link LoadingImage}.
 */
interface ImageOptions {
  /**
   * The props of the image.
   */
  readonly props: ImageProps;
}

/**
 * An image in a frame the caller's class sizes, such as by its aspect ratio: a shimmering block while it is a stand-in,
 * which loads no image, then the whole image in the frame.
 */
export const LoadingImage = <Msg>(h: Html.H<Msg>, options: ImageOptions) => {
  const { alt, isPlaceholder, src } = options.props;

  return h.span
    .attrs(placeholderAttributes(options.props))
    .class(styles.image, isPlaceholder && styles.placeholder)
    .children(
      isPlaceholder
        ? []
        : h.img.attrs({
            alt,
            src,
          }),
    );
};

/**
 * Options of {@link LoadingAvatar}.
 */
interface AvatarOptions {
  /**
   * The props of the avatar.
   */
  readonly props: LeafProps;
}

/**
 * A round frame the caller's class sizes, around the picture or initials the caller chains: a shimmering disc while it
 * is a stand-in.
 */
export const LoadingAvatar = <Msg>(h: Html.H<Msg>, options: AvatarOptions) => {
  return h.span.attrs(placeholderAttributes(options.props)).class(styles.avatar, options.props.isPlaceholder && styles.placeholder);
};

/**
 * Options of {@link LoadingIcon}.
 */
interface IconOptions {
  /**
   * The props of the icon.
   */
  readonly props: LeafProps;
}

/**
 * The box of the icon the caller chains, such as `StarIcon(h)`: a shimmering dot of the icon's size while it is a
 * stand-in.
 */
export const LoadingIcon = <Msg>(h: Html.H<Msg>, options: IconOptions) => {
  return h.span.attrs(placeholderAttributes(options.props)).class(styles.icon, options.props.isPlaceholder && styles.placeholder);
};
