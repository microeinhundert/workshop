import type { Html } from '@effect/ui/html';

import type { DraftCard as DraftCardData } from '#src/features/drafts/model/draft-card.ts';
import type { ChosenMode } from '#src/features/drafts/model/mode-choice.ts';
import type { UploadStatus } from '#src/features/drafts/model/upload-status.ts';
import { DraftCardCredit } from '#src/features/drafts/ui/draft-card/draft-card-credit.ts';
import { DraftCardDetails } from '#src/features/drafts/ui/draft-card/draft-card-details.ts';
import { DraftCardHeader } from '#src/features/drafts/ui/draft-card/draft-card-header.ts';
import { DraftCardMedia } from '#src/features/drafts/ui/draft-card/draft-card-media.ts';
import { DraftCardModes } from '#src/features/drafts/ui/draft-card/draft-card-modes.ts';
import { DraftCardUpload } from '#src/features/drafts/ui/draft-card/draft-card-upload.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCard}.
 */
interface DraftCardOptions<Msg> {
  /**
   * The message that the user chose photos in the upload control.
   */
  readonly onChooseFiles: (files: readonly File[]) => Msg;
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
 * The card that shows a draft in the chat, in the order it is read: its id, the upload control of the photo it asks for
 * or the generation modes it offers, its scene and person thumbnails, its prompt and chosen options and, for a snapshot
 * scene, the attribution and the share-alike warning. The upload and the choice of the mode are the changes it makes;
 * every other goes through the conversation.
 */
export const DraftCard = <Msg>(h: Html.H<Msg>, options: DraftCardOptions<Msg>) => {
  const { canUpload, card, upload } = options.props;

  return h.section
    .attr('aria-label', 'Draft')
    .class(styles.card)
    .children(
      DraftCardHeader(h, {
        props: {
          id: card.id,
        },
      }),
      ...DraftCardUpload(h, {
        onChooseFiles: options.onChooseFiles,
        props: {
          canUpload,
          slot: card.upload,
          status: upload,
        },
      }),
      ...DraftCardModes(h, options),
      DraftCardMedia(h, options),
      DraftCardDetails(h, options),
      ...DraftCardCredit(h, options),
    );
};
