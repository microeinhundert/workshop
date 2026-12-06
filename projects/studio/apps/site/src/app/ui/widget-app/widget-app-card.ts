import type { Html } from '@effect/ui/html';
import { Option } from 'effect';

import { WidgetAppLoading } from '#src/app/ui/widget-app/widget-app-loading.ts';
import { WidgetAppMessage, WidgetCard } from '#src/app/ui/widget-app/widget-app-messages.ts';
import type { ChosenMode } from '#src/features/drafts/model/mode-choice.ts';
import type { UploadStatus } from '#src/features/drafts/model/upload-status.ts';
import type { DraftCardUploadChoice } from '#src/features/drafts/ui/draft-card/draft-card-upload.ts';
import { DraftCard } from '#src/features/drafts/ui/draft-card/draft-card.ts';
import { ResultCard } from '#src/features/results/ui/result-card/result-card.ts';
import { SnapshotCard } from '#src/features/snapshots/ui/snapshot-card/snapshot-card.ts';

/**
 * Options of {@link WidgetAppCard}.
 */
interface WidgetAppCardOptions<Msg> {
  /**
   * The message that the user chose photos to upload in the draft card.
   */
  readonly onChooseFiles: DraftCardUploadChoice<Msg>;
  /**
   * The message that the user chose a generation mode in the draft card.
   */
  readonly onChooseMode: (mode: ChosenMode) => Msg;
  /**
   * The message that asks the host to open a link.
   */
  readonly onOpenLink: (url: string) => Msg;
  /**
   * The card to draw, if the widget holds a result a card shows, whether the host lets the widget upload files and
   * where the draft card's upload stands.
   */
  readonly props: {
    readonly canUpload: boolean;
    readonly card: Option.Option<typeof WidgetCard.Type>;
    readonly upload: UploadStatus;
  };
}

/**
 * Options of {@link WidgetAppCardShown}.
 */
interface WidgetAppCardShownOptions<Msg> extends Omit<WidgetAppCardOptions<Msg>, 'props'> {
  /**
   * The card the tool result is shown as, whether the host lets the widget upload files and where the draft card's
   * upload stands.
   */
  readonly props: {
    readonly canUpload: boolean;
    readonly card: typeof WidgetCard.Type;
    readonly upload: UploadStatus;
  };
}

/**
 * The card a tool result is shown as, by its kind. A new kind of card is a member of `WidgetCard`, and its case here.
 */
const WidgetAppCardShown = <Msg>(h: Html.H<Msg>, options: WidgetAppCardShownOptions<Msg>) => {
  const { canUpload, card, upload } = options.props;

  return WidgetCard.match(card, {
    DraftCard: (draft) => {
      return DraftCard(h, {
        onChooseFiles: options.onChooseFiles,
        onChooseMode: options.onChooseMode,
        props: {
          canUpload,
          card: draft.card,
          upload,
        },
      });
    },
    ResultCard: ({ card: resultCard }) => {
      return ResultCard(h, {
        onOpenLink: options.onOpenLink,
        props: resultCard,
      });
    },
    SnapshotCard: ({ card: snapshotCard }) => {
      return SnapshotCard(h, {
        props: snapshotCard,
      });
    },
  });
};

/**
 * The card of the widget: the one its tool result is shown as (`WidgetAppCardShown`), or a shimmering stand-in of a
 * card while the host has sent none.
 */
export const WidgetAppCard = <Msg>(h: Html.H<Msg>, options: WidgetAppCardOptions<Msg>) => {
  return Option.match(options.props.card, {
    onNone: () => {
      return WidgetAppLoading(h);
    },
    onSome: (shown) => {
      return WidgetAppCardShown(h, {
        onChooseFiles: options.onChooseFiles,
        onChooseMode: options.onChooseMode,
        onOpenLink: options.onOpenLink,
        props: {
          ...options.props,
          card: shown,
        },
      });
    },
  });
};

/**
 * Options of {@link WidgetAppCardSending}.
 */
interface WidgetAppCardSendingOptions {
  /**
   * The card to draw, if the widget holds a result a card shows, whether the host lets the widget upload files and
   * where the draft card's upload stands.
   */
  readonly props: WidgetAppCardOptions<typeof WidgetAppMessage.Type>['props'];
}

/**
 * The card of the widget (`WidgetAppCard`) sending the widget's own messages: the photos and the mode the user chose on
 * the draft card, and the links the result card asks the host to open.
 */
export const WidgetAppCardSending = (h: Html.H<typeof WidgetAppMessage.Type>, options: WidgetAppCardSendingOptions) => {
  return WidgetAppCard(h, {
    onChooseFiles: (slot, files) => {
      return WidgetAppMessage.ChoseUploadFiles({
        files,
        slot,
      });
    },
    onChooseMode: (mode) => {
      return WidgetAppMessage.ChoseMode({
        mode,
      });
    },
    onOpenLink: (url) => {
      return WidgetAppMessage.RequestedOpenLink({
        url,
      });
    },
    props: options.props,
  });
};
