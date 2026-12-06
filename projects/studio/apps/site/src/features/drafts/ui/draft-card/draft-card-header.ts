import type { Html } from '@effect/ui/html';
import { Eyebrow } from '@microeinhundert/studio-ui/shared/ui/eyebrow/eyebrow.ts';

import type { DraftId } from '#src/shared/model/identifiers.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCardHeader}.
 */
export interface DraftCardHeaderOptions {
  /**
   * The draft's id.
   */
  readonly props: {
    readonly id: DraftId;
  };
}

/**
 * The head of the card, read first: the eyebrow and the draft's id on one quiet line beneath it.
 */
export const DraftCardHeader = <Msg>(h: Html.H<Msg>, options: DraftCardHeaderOptions) => {
  return h.header.class(styles.header).children(Eyebrow(h).children('Draft'), h.p.class(styles.id).children(options.props.id));
};
