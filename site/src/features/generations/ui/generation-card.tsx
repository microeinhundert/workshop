import { DateTime, Function, Option } from 'effect';
import type { Handle } from 'remix/component';

import { cardState, cardTitle, createdDate, groupProgress, promptPreview } from '@/features/generations/model/gallery-display';
import type { GenerationCardSchema } from '@/features/generations/model/gallery-views';
import { GenerationCardActions } from '@/features/generations/ui/generation-card-actions';
import { GenerationCardPreview } from '@/features/generations/ui/generation-card-preview';
import { StatePill } from '@/shared/ui/state-pill';

import styles from '@/features/generations/ui/generation-card.module.css';

/**
 * Props of {@link GenerationCard}: the generation or group it shows.
 */
interface GenerationCardProps {
  readonly card: typeof GenerationCardSchema.Type;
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
          {Option.match(groupProgress(card), {
            onNone: Function.constNull,
            onSome: (progress) => {
              return <p class={styles.progress}>{progress}</p>;
            },
          })}
          <p class={styles.prompt}>{promptPreview(card)}</p>
          <GenerationCardActions card={card} />
        </div>
      </article>
    );
  };
};
