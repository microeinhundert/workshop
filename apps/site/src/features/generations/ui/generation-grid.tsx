import { Array } from 'effect';
import type { Handle } from 'remix/component';

import { newestFirst } from '#src/features/generations/model/gallery-display.ts';
import type { GenerationCardSchema } from '#src/features/generations/model/gallery-views.ts';
import { GenerationCard } from '#src/features/generations/ui/generation-card.tsx';

import styles from '#src/features/generations/ui/generation-grid.module.css';

/**
 * Props of {@link GenerationGrid}: the cards of the shown page.
 */
interface GenerationGridProps {
  readonly cards: readonly (typeof GenerationCardSchema.Type)[];
}

/**
 * The grid of generation cards, newest first.
 */
export const GenerationGrid = (handle: Handle<GenerationGridProps>) => {
  return () => {
    return (
      <div aria-busy="false" aria-label="Saved generations" class={styles.grid} id="grid">
        {Array.map(Array.take(newestFirst(handle.props.cards), 1), (card) => {
          return <GenerationCard card={card} key={`${card.draftId}/${card.requestId}`} />;
        })}
      </div>
    );
  };
};
