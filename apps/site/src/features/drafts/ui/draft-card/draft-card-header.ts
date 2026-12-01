import type { Html } from '@effect/ui/html';
import { Eyebrow } from '@studio/ui/shared/ui/eyebrow/eyebrow.ts';
import { StatePill } from '@studio/ui/shared/ui/state-pill/state-pill.ts';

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
 * The tone of the status pill: ready once every image is attached.
 */
const pillTone = (isComplete: boolean) => {
  if (isComplete) {
    return 'ready';
  }

  return 'waiting';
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
      StatePill(h, {
        props: {
          tone: pillTone(status.isComplete),
        },
      })
        .class(styles.pill)
        .children(status.headline),
    ),
    h.h2.class(styles.summary).children(status.summary),
  );
};
