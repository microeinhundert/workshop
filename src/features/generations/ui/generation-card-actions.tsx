import type { Handle } from 'remix/component';

import { cardDeletion, type DeletionTarget } from '@/features/generations/model/deletion-target';
import { deleteLabel, viewLabel } from '@/features/generations/model/gallery-display';
import type { GenerationCardSchema } from '@/features/generations/model/gallery-views';
import { type ComponentProgram, onEvent } from '@/shared/ui/component-programs';

import styles from '@/features/generations/ui/generation-card-actions.module.css';

/**
 * Props of {@link GenerationCardActions}: the card and the program that asks to delete it.
 */
interface GenerationCardActionsProps {
  readonly card: typeof GenerationCardSchema.Type;
  readonly onDelete: (target: DeletionTarget) => ComponentProgram;
}

/**
 * The card's view link and delete button.
 */
export const GenerationCardActions = (handle: Handle<GenerationCardActionsProps>) => {
  const requestDeletion = onEvent(handle, 'click', () => {
    return handle.props.onDelete(cardDeletion(handle.props.card));
  });

  return () => {
    const { card } = handle.props;

    return (
      <div class={styles.actions}>
        {card.view_url !== undefined && (
          <a class={styles.view} data-rmx-prefetch="intent" href={card.view_url}>
            {viewLabel(card)}
          </a>
        )}
        <button aria-label={deleteLabel(card)} class={styles.delete} mix={requestDeletion} title="Delete generation" type="button">
          <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
            <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7" />
          </svg>
        </button>
      </div>
    );
  };
};
