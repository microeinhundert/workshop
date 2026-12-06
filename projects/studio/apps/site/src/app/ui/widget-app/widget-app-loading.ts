import type { Html } from '@effect/ui/html';
import { LoadingImage, LoadingRegion, LoadingText } from '@microeinhundert/studio-ui/shared/ui/loading/loading.ts';

import styles from '#src/app/ui/widget-app/widget-app.module.css';

/**
 * The props every stand-in leaf of the loading card shares: each is a stand-in.
 */
const STAND_IN = {
  isPlaceholder: true,
};

/**
 * Options of {@link WidgetAppLoadingBar}.
 */
interface WidgetAppLoadingBarOptions {
  /**
   * The text of typical length it stands for.
   */
  readonly props: {
    readonly text: string;
  };
}

/**
 * A shimmering bar as long as the text of typical length it stands for.
 */
const WidgetAppLoadingBar = <Msg>(h: Html.H<Msg>, options: WidgetAppLoadingBarOptions) => {
  return LoadingText(h, {
    props: STAND_IN,
  }).children(options.props.text);
};

/**
 * The stand-in of the card's head: the eyebrow and the pill on one row, and the headline beneath them.
 */
const WidgetAppLoadingHead = <Msg>(h: Html.H<Msg>) => {
  return [
    h.div.class(styles.loadingTopline).children(
      WidgetAppLoadingBar(h, {
        props: {
          text: 'Studio',
        },
      }),
      WidgetAppLoadingBar(h, {
        props: {
          text: 'Waiting for you',
        },
      }),
    ),
    WidgetAppLoadingBar(h, {
      props: {
        text: 'Next: the step that comes next',
      },
    }).class(styles.loadingHeadline),
  ];
};

/**
 * The stand-in of the card's picture: a shimmering block as wide as the card.
 */
const WidgetAppLoadingPicture = <Msg>(h: Html.H<Msg>) => {
  return LoadingImage(h, {
    props: {
      ...STAND_IN,
      alt: '',
      src: '',
    },
  }).class(styles.loadingPicture);
};

/**
 * The card the widget shows until the host sends the tool result: the shape of a Studio card, an eyebrow and a pill,
 * a headline, a picture and a line, drawn as one shimmering stand-in in a busy region that announces what loads.
 */
export const WidgetAppLoading = <Msg>(h: Html.H<Msg>) => {
  return LoadingRegion(h, {
    props: {
      isLoading: true,
      label: 'Loading the Studio card',
    },
    view: [
      ...WidgetAppLoadingHead(h),
      WidgetAppLoadingPicture(h),
      WidgetAppLoadingBar(h, {
        props: {
          text: 'A line of typical length',
        },
      }),
    ],
  }).class(styles.loadingCard);
};
