import { DateTime } from 'effect';
import type { Handle } from 'remix/component';

import type { DeletionTarget } from '@/features/generations/model/deletion-target';
import { cardState, cardTitle, createdDate, promptPreview } from '@/features/generations/model/gallery-display';
import type { GenerationCardSchema } from '@/features/generations/model/gallery-views';
import { GenerationCardActions } from '@/features/generations/ui/generation-card-actions';
import { GenerationCardPreview } from '@/features/generations/ui/generation-card-preview';
import type { ComponentProgram } from '@/shared/ui/component-programs';
import { StatePill } from '@/shared/ui/state-pill';

import styles from '@/features/generations/ui/generation-card.module.css';

/**
 * Props of {@link GenerationCard}: the generation or group it shows and the program that asks to delete it.
 */
interface GenerationCardProps {
  readonly card: typeof GenerationCardSchema.Type;
  readonly onDelete: (target: DeletionTarget) => ComponentProgram;
}

/**
 * One gallery card for a generation or group: its preview, title, status, date, group progress, prompt excerpt and
 * actions.
 */
export const GenerationCard = (handle: Handle<GenerationCardProps>) => {
  return () => {
    const { card } = handle.props;

    return (
      <article class={styles.card}>
        <GenerationCardPreview card={card} />
        <div class={styles.body}>
          <div class={styles.heading}>
            <h2 class={styles.title}>{cardTitle(card)}</h2>
            <StatePill tone={cardState(card)}>{card.status}</StatePill>
          </div>
          <time class={styles.date} dateTime={DateTime.formatIso(card.created)}>
            {createdDate(card)}
          </time>
          {card.kind === 'bulk' && (
            <p class={styles.progress}>
              {card.counts.ready} of {card.count} ready
            </p>
          )}
          <p class={styles.prompt}>{promptPreview(card)}</p>
          <GenerationCardActions card={card} onDelete={handle.props.onDelete} />
        </div>
      </article>
    );
  };
};
