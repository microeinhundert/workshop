import { Array } from 'effect';
import type { Handle } from 'remix/component';

import type { DeletionTarget } from '@/features/generations/model/deletion-target';
import { newestFirst } from '@/features/generations/model/gallery-display';
import type { GenerationCardSchema } from '@/features/generations/model/gallery-views';
import { GenerationCard } from '@/features/generations/ui/generation-card';
import type { ComponentProgram } from '@/shared/ui/component-programs';

import styles from '@/features/generations/ui/generation-grid.module.css';

/**
 * Props of {@link GenerationGrid}: the cards of the shown page and the program that asks to delete one.
 */
interface GenerationGridProps {
  readonly cards: readonly (typeof GenerationCardSchema.Type)[];
  readonly onDelete: (target: DeletionTarget) => ComponentProgram;
}

/**
 * The grid of generation cards, newest first.
 */
export const GenerationGrid = (handle: Handle<GenerationGridProps>) => {
  return () => {
    return (
      <div aria-busy="false" aria-label="Saved generations" class={styles.grid} id="grid">
        {Array.map(newestFirst(handle.props.cards), (card) => {
          return <GenerationCard card={card} key={`${card.draft_id}/${card.request_id}`} onDelete={handle.props.onDelete} />;
        })}
      </div>
    );
  };
};
