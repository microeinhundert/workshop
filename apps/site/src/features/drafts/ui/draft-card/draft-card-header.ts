import type { Html } from '@effect/ui/html';
import { Chip, ChipDot } from '@studio/ui/shared/ui/chip/chip.ts';
import { Eyebrow } from '@studio/ui/shared/ui/eyebrow/eyebrow.ts';

import type { DraftCardStatus } from '#src/features/drafts/model/draft-card-status.ts';
import type { DraftId } from '#src/shared/model/identifiers.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCardHeader}: the draft's id and status, as its `props`.
 */
export interface DraftCardHeaderOptions {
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
 * The head of the card, read first: the eyebrow and the draft's id, who the draft waits for as a pill, and the line it
 * leads with, what is still needed or the step that comes next.
 */
export const DraftCardHeader = <Msg>(h: Html.H<Msg>, options: DraftCardHeaderOptions) => {
  const { id, status } = options.props;

  return h.header.class(styles.header).children(
    h.div.class(styles.topline).children(
      Eyebrow(h).children('Draft'),
      h.span.class(styles.id).children(id),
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
  );
};
