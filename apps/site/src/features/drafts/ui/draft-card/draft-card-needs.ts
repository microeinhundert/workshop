import type { Html } from '@effect/ui/html';
import { SectionTitle } from '@studio/ui/shared/ui/section-title/section-title.ts';
import { StatePill } from '@studio/ui/shared/ui/state-pill/state-pill.ts';
import { Array } from 'effect';

import type { DraftCardStatus } from '#src/features/drafts/model/draft-card-status.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCardNeeds}: the draft's status, as its `props`.
 */
export interface DraftCardNeedsOptions {
  readonly props: {
    readonly status: DraftCardStatus;
  };
}

/**
 * What the draft still needs: the images it lacks, or that every image is attached, and the step that comes next.
 */
const DraftCardNeedsList = <Msg>(h: Html.H<Msg>, options: DraftCardNeedsOptions) => {
  const { isComplete, missing, next } = options.props.status;

  if (isComplete) {
    return h.p.class(styles.note).children(`Both photos are attached. Next: ${next}.`);
  }

  return h.ul.class(styles.needs).children(
    ...Array.map(missing, (title) => {
      return h.li.class(styles.need).children(`${title} still needed`);
    }),
  );
};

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
 * The status of the draft: who it waits for as a pill, and what it still needs.
 */
export const DraftCardNeeds = <Msg>(h: Html.H<Msg>, options: DraftCardNeedsOptions) => {
  const { headline, isComplete } = options.props.status;

  return h.div.class(styles.section).children(
    h.div.class(styles.heading).children(
      SectionTitle(h).children('Status'),
      StatePill(h, {
        props: {
          tone: pillTone(isComplete),
        },
      }).children(headline),
    ),
    DraftCardNeedsList(h, options),
  );
};
