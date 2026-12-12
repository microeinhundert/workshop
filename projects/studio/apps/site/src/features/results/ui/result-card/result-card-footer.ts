import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { DownloadIcon } from '@microeinhundert/studio-icons/shared/ui/download.ts';
import { InfoIcon } from '@microeinhundert/studio-icons/shared/ui/info.ts';
import { ButtonControl, type ButtonVariant } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { Array, Function, Option, String } from 'effect';

import { imageSummary, type ResultCardPlace } from '#src/features/results/model/result-card-summary.ts';
import type { ResultCardImageSchema } from '#src/features/results/model/result-card.ts';

import styles from '#src/features/results/ui/result-card/result-card.module.css';

/**
 * Props of {@link ResultCardFooter}: the image and its place in the card.
 */
interface ResultCardFooterProps extends ResultCardPlace {
  readonly image: typeof ResultCardImageSchema.Type;
}

/**
 * Options of {@link ResultCardFooter}.
 */
interface ResultCardFooterOptions<Msg> {
  /**
   * The message that asks the host to open a URL.
   */
  readonly onOpenLink: (url: string) => Msg;
  /**
   * The image.
   */
  readonly props: ResultCardFooterProps;
}

/**
 * Props of {@link ResultCardFooterButton}: its label, icon and look, and the URL it asks the host to open, if the image
 * has one.
 */
interface ResultCardFooterButtonProps<Msg> {
  readonly icon: View.Content<Msg>;
  readonly label: string;
  readonly url: string | undefined;
  readonly variant: ButtonVariant;
}

/**
 * Options of {@link ResultCardFooterButton}.
 */
interface ResultCardFooterButtonOptions<Msg> {
  /**
   * The message that asks the host to open a URL.
   */
  readonly onOpenLink: (url: string) => Msg;
  /**
   * The props of the button.
   */
  readonly props: ResultCardFooterButtonProps<Msg>;
}

/**
 * A labelled button of a single image, a full-size tap target that asks the host to open its URL; none while the image
 * has no such URL.
 */
const ResultCardFooterButton = <Msg>(h: Html.H<Msg>, options: ResultCardFooterButtonOptions<Msg>) => {
  const { icon, label, url, variant } = options.props;

  return Option.map(Option.fromUndefinedOr(url), (shown) => {
    return ButtonControl(h, {
      onPress: options.onOpenLink(shown),
      props: {
        type: 'button',
        variant,
      },
    }).children(icon, label);
  });
};

/**
 * The Download and Details buttons of a single image, sharing the row equally; nothing for an image that has neither.
 */
const ResultCardFooterButtons = <Msg>(h: Html.H<Msg>, options: ResultCardFooterOptions<Msg>) => {
  const { image } = options.props;

  const buttons = Array.getSomes([
    ResultCardFooterButton(h, {
      onOpenLink: options.onOpenLink,
      props: {
        icon: DownloadIcon(h),
        label: 'Download',
        url: image.downloadUrl,
        variant: 'primary',
      },
    }),
    ResultCardFooterButton(h, {
      onOpenLink: options.onOpenLink,
      props: {
        icon: InfoIcon(h),
        label: 'Details',
        url: image.detailsUrl,
        variant: 'secondary',
      },
    }),
  ]);

  return Array.match(buttons, {
    onEmpty: Function.constant([]),
    onNonEmpty: (shown) => {
      return [h.div.class(styles.buttons).children(...shown)];
    },
  });
};

/**
 * The line of an image's size and day; none for an image that has neither.
 */
const ResultCardFooterSummary = <Msg>(h: Html.H<Msg>, options: ResultCardFooterOptions<Msg>) => {
  return Option.match(Option.liftPredicate(imageSummary(options.props.image), String.isNonEmpty), {
    onNone: Function.constant([]),
    onSome: (summary) => {
      return [h.p.class(styles.summary).children(summary)];
    },
  });
};

/**
 * What stands beneath an image's picture: the line of its size and day and, for a single image, its Download and
 * Details buttons under it across the card's width, since a group's tiles carry theirs over the picture; nothing for an
 * image that has neither.
 */
export const ResultCardFooter = <Msg>(h: Html.H<Msg>, options: ResultCardFooterOptions<Msg>) => {
  const buttons = options.props.count === 1 ? ResultCardFooterButtons(h, options) : [];
  const parts = [...ResultCardFooterSummary(h, options), ...buttons];

  return Array.match(parts, {
    onEmpty: Function.constant([]),
    onNonEmpty: (shown) => {
      return [h.div.class(styles.footer).children(...shown)];
    },
  });
};
