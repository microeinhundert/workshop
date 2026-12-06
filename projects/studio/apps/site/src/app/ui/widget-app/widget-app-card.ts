import type { Html } from '@effect/ui/html';
import { Option } from 'effect';

import { WidgetAppLoading } from '#src/app/ui/widget-app/widget-app-loading.ts';
import { WidgetCard } from '#src/app/ui/widget-app/widget-app-messages.ts';
import type { UploadStatus } from '#src/features/drafts/model/upload-status.ts';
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
  readonly onChooseFiles: (files: readonly File[]) => Msg;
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
 * The card of the widget: the one its tool result is shown as, or a shimmering stand-in of a card while the host has sent none. A new
 * kind of card is a member of `WidgetCard`, and its case here.
 */
export const WidgetAppCard = <Msg>(h: Html.H<Msg>, options: WidgetAppCardOptions<Msg>) => {
  const { canUpload, card, upload } = options.props;

  return Option.match(card, {
    onNone: () => {
      return WidgetAppLoading(h);
    },
    onSome: (shown) => {
      return WidgetCard.match(shown, {
        DraftCard: (draft) => {
          return DraftCard(h, {
            onChooseFiles: options.onChooseFiles,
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
    },
  });
};
