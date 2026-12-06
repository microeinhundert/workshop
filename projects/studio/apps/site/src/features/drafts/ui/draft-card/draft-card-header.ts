import type { Html } from '@effect/ui/html';
import { Chip, ChipDot } from '@microeinhundert/studio-ui/shared/ui/chip/chip.ts';
import { Eyebrow } from '@microeinhundert/studio-ui/shared/ui/eyebrow/eyebrow.ts';

import type { DraftCardStatus } from '#src/features/drafts/model/draft-card-status.ts';
import type { DraftId } from '#src/shared/model/identifiers.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCardHeader}.
 */
export interface DraftCardHeaderOptions {
  /**
   * The draft's id and status.
   */
  readonly props: {
    readonly id: DraftId;
    readonly status: DraftCardStatus;
  };
}

/**
 * The tone of the status dot: good once every image is attached, waiting until then.
 */
const dotTone = (isComplete: boolean) => {
  if (isComplete) {
    return 'success';
  }

  return 'warning';
};

/**
 * The head of the card, read first: the eyebrow and who the draft waits for as a pill on one row, the line it leads
 * with, what is still needed or the step that comes next, and the draft's id on one quiet line beneath it.
 */
export const DraftCardHeader = <Msg>(h: Html.H<Msg>, options: DraftCardHeaderOptions) => {
  const { id, status } = options.props;

  return h.header.class(styles.header).children(
    h.div.class(styles.topline).children(
      Eyebrow(h).children('Draft'),
      Chip(h, {
        element: h.span.class(styles.pill),
        leading: [
          ChipDot(h, {
            props: {
              tone: dotTone(status.isComplete),
            },
          }),
        ],
        props: {
          label: status.headline,
          size: 'compact',
          tone: 'glass',
        },
      }),
    ),
    h.h2.class(styles.summary).children(status.summary),
    h.p.class(styles.id).children(id),
  );
};
