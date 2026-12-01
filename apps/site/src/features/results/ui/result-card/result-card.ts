import type { Html } from '@effect/ui/html';
import { Button } from '@studio/ui/shared/ui/button/button.ts';
import { Spinner } from '@studio/ui/shared/ui/spinner/spinner.ts';
import { Array, Function, Option, Predicate } from 'effect';

import { actionName, imageName, imageSummary, isGenerating, pictureNote, type ResultCardPlace } from '#src/features/results/model/result-card-summary.ts';
import type { ResultCardImageSchema, ResultCardSchema } from '#src/features/results/model/result-card.ts';

import styles from '#src/features/results/ui/result-card/result-card.module.css';

/**
 * Options of {@link ResultCard}: the message that asks the host to open a URL, and the card as `props`.
 */
interface ResultCardOptions<Msg> {
  readonly onOpenLink: (url: string) => Msg;
  readonly props: typeof ResultCardSchema.Type;
}

/**
 * Props of {@link ResultCardImage}: the image and its place in the card.
 */
interface ResultCardImageProps extends ResultCardPlace {
  readonly image: typeof ResultCardImageSchema.Type;
}

/**
 * Options of {@link ResultCardImage}: the message that asks the host to open a URL, and the image as `props`.
 */
interface ResultCardImageOptions<Msg> {
  readonly onOpenLink: (url: string) => Msg;
  readonly props: ResultCardImageProps;
}

/**
 * Options of {@link ResultCardPicture} and {@link ResultCardNote}: the image as `props`.
 */
interface ResultCardPictureOptions {
  readonly props: ResultCardImageProps;
}

/**
 * Props of {@link ResultCardAction}: the button's label and the place of the image it belongs to.
 */
interface ResultCardActionProps extends ResultCardPlace {
  readonly label: string;
}

/**
 * Options of {@link ResultCardAction}: the message a press sends, and its `props`.
 */
interface ResultCardActionOptions<Msg> {
  readonly onPress: Msg;
  readonly props: ResultCardActionProps;
}

/**
 * One of an image's two buttons, labelled with its verb and named after its image in a group.
 */
const ResultCardAction = <Msg>(h: Html.H<Msg>, options: ResultCardActionOptions<Msg>) => {
  const { label, ...place } = options.props;

  return Button(h, {
    onPress: options.onPress,
    props: {
      variant: 'secondary',
    },
  })
    .attr('aria-label', actionName(label, place))
    .class(styles.action)
    .children(label);
};

/**
 * Props of {@link ResultCardLink}: the button's label and place, and the URL it asks the host to open, if the image has
 * one.
 */
interface ResultCardLinkProps extends ResultCardActionProps {
  readonly url: string | undefined;
}

/**
 * Options of {@link ResultCardLink}: the message that asks the host to open a URL, and its `props`.
 */
interface ResultCardLinkOptions<Msg> {
  readonly onOpenLink: (url: string) => Msg;
  readonly props: ResultCardLinkProps;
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
 * The Download and Details buttons of a finished image, each asking the host to open its URL; nothing for an image
 * that has neither.
 */
const ResultCardActions = <Msg>(h: Html.H<Msg>, options: ResultCardImageOptions<Msg>) => {
  const { image, ...place } = options.props;

  const buttons = Array.getSomes([
    ResultCardLink(h, {
      onOpenLink: options.onOpenLink,
      props: {
        ...place,
        label: 'Download',
        url: image.downloadUrl,
      },
    }),
    ResultCardLink(h, {
      onOpenLink: options.onOpenLink,
      props: {
        ...place,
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
      .class(styles.note)
      .children(Spinner(h), h.span.children(pictureNote(image)));
  }

  return h.div.class(styles.note).children(h.span.children(pictureNote(image)));
};

/**
 * The picture of an image, drawn from the base64 preview the tool result carries, or its note where there is none.
 */
const ResultCardPicture = <Msg>(h: Html.H<Msg>, options: ResultCardPictureOptions) => {
  const { image, ...place } = options.props;

  return Option.match(Option.fromUndefinedOr(image.preview), {
    onNone: () => {
      return ResultCardNote(h, options);
    },
    onSome: (preview) => {
      return h.img
        .attrs({
          alt: imageName(place),
          src: `data:${preview.mime};base64,${preview.data}`,
        })
        .class(styles.picture);
    },
  });
};

/**
 * One image of the card: its picture, its summary of size, model and day, and its Download and Details buttons.
 */
const ResultCardImage = <Msg>(h: Html.H<Msg>, options: ResultCardImageOptions<Msg>) => {
  return h.article
    .attr('aria-label', imageName(options.props))
    .class(styles.image)
    .children(ResultCardPicture(h, options), h.p.class(styles.summary).children(imageSummary(options.props.image)), ResultCardActions(h, options));
};

/**
 * The card that shows the generated images of a tool result in the chat: the one image of a single result, or a grid of
 * a group's images. It only shows: Download and Details ask the host to open the original's download URL and the
 * result page, and nothing here calls a tool.
 */
export const ResultCard = <Msg>(h: Html.H<Msg>, options: ResultCardOptions<Msg>) => {
  const { images } = options.props;

  return h.section
    .attr('aria-label', 'Generated images')
    .class(styles.card, Predicate.isTupleOf(images, 1) && styles.single)
    .children(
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
    );
};
