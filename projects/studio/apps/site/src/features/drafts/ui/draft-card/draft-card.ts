import type { Html } from '@effect/ui/html';

import type { DraftCard as DraftCardData } from '#src/features/drafts/model/draft-card.ts';
import type { ChosenMode } from '#src/features/drafts/model/mode-choice.ts';
import type { UploadStatus } from '#src/features/drafts/model/upload-status.ts';
import { DraftCardCredit } from '#src/features/drafts/ui/draft-card/draft-card-credit.ts';
import { DraftCardDetails } from '#src/features/drafts/ui/draft-card/draft-card-details.ts';
import { DraftCardHeader } from '#src/features/drafts/ui/draft-card/draft-card-header.ts';
import { DraftCardMedia } from '#src/features/drafts/ui/draft-card/draft-card-media.ts';
import { DraftCardModes } from '#src/features/drafts/ui/draft-card/draft-card-modes.ts';
import { DraftCardStatus } from '#src/features/drafts/ui/draft-card/draft-card-status.ts';
import { DraftCardUpload, type DraftCardUploadChoice } from '#src/features/drafts/ui/draft-card/draft-card-upload.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCard}.
 */
interface DraftCardOptions<Msg> {
  /**
   * The message that the user chose photos for a slot of the card.
   */
  readonly onChooseFiles: DraftCardUploadChoice<Msg>;
  /**
   * The message that the user chose a generation mode.
   */
  readonly onChooseMode: (mode: ChosenMode) => Msg;
  /**
   * The draft it shows, whether the host lets the card upload photos and where its save stands.
   */
  readonly props: {
    readonly canUpload: boolean;
    readonly card: DraftCardData;
    readonly upload: UploadStatus;
  };
}

/**
 * The card that shows a draft in the chat, in the order it is read: its id, the upload button of a reference photo it
 * asks for, its scene and person pictures, each the upload control of its own photo while the draft takes them, the
 * generation modes it offers, what it says of its save, its prompt and chosen options and, for a snapshot scene, the
 * attribution and the share-alike warning. The uploads and the choice of the mode are the changes it makes; every other
 * goes through the conversation.
 */
export const DraftCard = <Msg>(h: Html.H<Msg>, options: DraftCardOptions<Msg>) => {
  return h.section
    .attr('aria-label', 'Draft')
    .class(styles.card)
    .children(
      DraftCardHeader(h, {
        props: {
          id: options.props.card.id,
        },
      }),
      ...DraftCardUpload(h, options),
      DraftCardMedia(h, options),
      ...DraftCardModes(h, options),
      ...DraftCardStatus(h, options),
      DraftCardDetails(h, options),
      ...DraftCardCredit(h, options),
    );
};
