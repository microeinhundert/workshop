import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { DownloadIcon } from '@microeinhundert/studio-icons/shared/ui/download.ts';
import { InfoIcon } from '@microeinhundert/studio-icons/shared/ui/info.ts';
import { AmbientBackdropStill } from '@microeinhundert/studio-ui/shared/ui/ambient-backdrop/ambient-backdrop-still.ts';
import { IconButton } from '@microeinhundert/studio-ui/shared/ui/icon-button/icon-button.ts';
import { IMAGE_SHEEN } from '@microeinhundert/studio-ui/shared/ui/loading/loading.ts';
import { Spinner } from '@microeinhundert/studio-ui/shared/ui/spinner/spinner.ts';
import { Array, Function, Option, Predicate } from 'effect';

import { actionName, cardTitle, imageName, isGenerating, pictureNote, type ResultCardPlace } from '#src/features/results/model/result-card-summary.ts';
import type { ResultCardImageSchema, ResultCardSchema } from '#src/features/results/model/result-card.ts';
import { ResultCardFooter } from '#src/features/results/ui/result-card/result-card-footer.ts';
import { dataUrl } from '#src/shared/lib/data-url.ts';

import styles from '#src/features/results/ui/result-card/result-card.module.css';

/**
 * Options of {@link ResultCard}.
 */
interface ResultCardOptions<Msg> {
  /**
   * The message that asks the host to open a URL.
   */
  readonly onOpenLink: (url: string) => Msg;
  /**
   * The card.
   */
  readonly props: typeof ResultCardSchema.Type;
}

/**
 * Props of {@link ResultCardImage}: the image and its place in the card.
 */
interface ResultCardImageProps extends ResultCardPlace {
  readonly image: typeof ResultCardImageSchema.Type;
}

/**
 * Options of {@link ResultCardImage}.
 */
interface ResultCardImageOptions<Msg> {
  /**
   * The message that asks the host to open a URL.
   */
  readonly onOpenLink: (url: string) => Msg;
  /**
   * The image.
   */
  readonly props: ResultCardImageProps;
}

/**
 * Options of {@link ResultCardPicture} and {@link ResultCardNote}.
 */
interface ResultCardPictureOptions {
  /**
   * The image.
   */
  readonly props: ResultCardImageProps;
}

/**
 * Props of {@link ResultCardAction}: the button's label, the icon it shows and the place of the image it belongs to.
 */
interface ResultCardActionProps<Msg> extends ResultCardPlace {
  readonly icon: View.Content<Msg>;
  readonly label: string;
}

/**
 * Options of {@link ResultCardAction}.
 */
interface ResultCardActionOptions<Msg> {
  /**
   * The message a press sends.
   */
  readonly onPress: Msg;
  /**
   * The props of the action.
   */
  readonly props: ResultCardActionProps<Msg>;
}

/**
 * One of an image's two icon buttons, named by its verb and, in a group, by its image.
 */
const ResultCardAction = <Msg>(h: Html.H<Msg>, options: ResultCardActionOptions<Msg>) => {
  const { icon, label, ...place } = options.props;

  return IconButton(h, {
    onPress: options.onPress,
    props: {
      label: actionName(label, place),
      type: 'button',
    },
  })
    .class(styles.action)
    .children(icon);
};

/**
 * Props of {@link ResultCardLink}: the button's label and place, and the URL it asks the host to open, if the image has
 * one.
 */
interface ResultCardLinkProps<Msg> extends ResultCardActionProps<Msg> {
  readonly url: string | undefined;
}

/**
 * Options of {@link ResultCardLink}.
 */
interface ResultCardLinkOptions<Msg> {
  /**
   * The message that asks the host to open a URL.
   */
  readonly onOpenLink: (url: string) => Msg;
  /**
   * The props of the link.
   */
  readonly props: ResultCardLinkProps<Msg>;
}

/**
 * The button of an image that asks the host to open a URL, none while the image has no such URL.
 */
const ResultCardLink = <Msg>(h: Html.H<Msg>, options: ResultCardLinkOptions<Msg>) => {
  const { url, ...action } = options.props;

  return Option.map(Option.fromUndefinedOr(url), (shown) => {
    return ResultCardAction(h, {
      onPress: options.onOpenLink(shown),
      props: action,
    });
  });
};

/**
 * The Download and Details icon buttons of a finished image of a group, each asking the host to open its URL, laid
 * over its tile; nothing for an image that has neither.
 */
const ResultCardActions = <Msg>(h: Html.H<Msg>, options: ResultCardImageOptions<Msg>) => {
  const { image, ...place } = options.props;

  const buttons = Array.getSomes([
    ResultCardLink(h, {
      onOpenLink: options.onOpenLink,
      props: {
        ...place,
        icon: DownloadIcon(h),
        label: 'Download',
        url: image.downloadUrl,
      },
    }),
    ResultCardLink(h, {
      onOpenLink: options.onOpenLink,
      props: {
        ...place,
        icon: InfoIcon(h),
        label: 'Details',
        url: image.detailsUrl,
      },
    }),
  ]);

  return Array.match(buttons, {
    onEmpty: Function.constant([]),
    onNonEmpty: (shown) => {
      return [h.div.class(styles.actions).children(...shown)];
    },
  });
};

/**
 * What stands where an image's picture would be: the progress of one still generating, announced as a status beside a
 * spinner, or the reason a finished or ended image has no picture.
 */
const ResultCardNote = <Msg>(h: Html.H<Msg>, options: ResultCardPictureOptions) => {
  const { image } = options.props;

  if (isGenerating(image)) {
    return h.div
      .attr('role', 'status')
      .class(styles.note, styles.generating, IMAGE_SHEEN)
      .children(Spinner(h), h.span.children(pictureNote(image)));
  }

  return h.div.class(styles.note).children(h.span.children(pictureNote(image)));
};

/**
 * The picture of an image, drawn from the base64 preview the tool result carries and contained whole over a blurred
 * copy of itself, as the Site's viewers draw theirs; or its note where there is none.
 */
const ResultCardPicture = <Msg>(h: Html.H<Msg>, options: ResultCardPictureOptions) => {
  const { image, ...place } = options.props;

  return Option.match(Option.fromUndefinedOr(image.preview), {
    onNone: () => {
      return ResultCardNote(h, options);
    },
    onSome: (preview) => {
      const src = dataUrl(preview);

      return h.div.class(styles.still).children(
        AmbientBackdropStill(h, {
          props: src,
        }),
        h.img
          .attrs({
            alt: imageName(place),
            src,
          })
          .class(styles.picture),
      );
    },
  });
};

/**
 * The picture of an image as a button that asks the host to open the image's result page; the picture alone while the
 * image has no such page or no picture.
 */
const ResultCardPreview = <Msg>(h: Html.H<Msg>, options: ResultCardImageOptions<Msg>) => {
  const { image, ...place } = options.props;

  const picture = ResultCardPicture(h, {
    props: options.props,
  });

  const detailsUrl = Option.filter(Option.fromUndefinedOr(image.detailsUrl), () => {
    return Predicate.isNotUndefined(image.preview);
  });

  return Option.match(detailsUrl, {
    onNone: Function.constant(picture),
    onSome: (url) => {
      return h.button
        .attrs({
          'aria-label': `Open ${imageName(place)}`,
          type: 'button',
        })
        .on('click', options.onOpenLink(url))
        .class(styles.preview)
        .children(picture);
    },
  });
};

/**
 * One image of the card: its picture, in a group with its Download and Details icon buttons laid over its corner, and
 * beneath it its footer, which holds a single image's buttons as full-size tap targets.
 */
const ResultCardImage = <Msg>(h: Html.H<Msg>, options: ResultCardImageOptions<Msg>) => {
  const overlay = options.props.count === 1 ? [] : ResultCardActions(h, options);

  return h.article
    .attr('aria-label', imageName(options.props))
    .class(styles.image)
    .children(h.div.class(styles.frame).children(ResultCardPreview(h, options), ...overlay), ...ResultCardFooter(h, options));
};

/**
 * The header of the card: its title.
 */
const ResultCardHeader = <Msg>(h: Html.H<Msg>, options: ResultCardOptions<Msg>) => {
  return h.header.class(styles.header).children(h.h2.class(styles.title).children(cardTitle(options.props.images.length)));
};

/**
 * The card that shows the generated images of a tool result in the chat: a header, then the one image of a single
 * result, or a tight grid of a group's images. It only shows: Download and Details ask the host to open the original's
 * download URL and the result page, and nothing here calls a tool.
 */
export const ResultCard = <Msg>(h: Html.H<Msg>, options: ResultCardOptions<Msg>) => {
  const { images } = options.props;

  return h.section
    .attr('aria-label', 'Generated images')
    .class(styles.card, Predicate.isTupleOf(images, 1) && styles.single)
    .children(
      ResultCardHeader(h, options),
      h.div.class(styles.images).children(
        ...Array.map(images, (image, index) => {
          return ResultCardImage(h, {
            onOpenLink: options.onOpenLink,
            props: {
              count: images.length,
              image,
              position: index + 1,
            },
          });
        }),
      ),
    );
};
