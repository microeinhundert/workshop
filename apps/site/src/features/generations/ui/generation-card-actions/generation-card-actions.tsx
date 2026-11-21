import { Function, Option } from 'effect';
import type { Handle } from 'remix/component';

import { cardDeletion } from '#src/features/generations/model/deletion-target.ts';
import { cardFavorite, deleteLabel, viewLabel } from '#src/features/generations/model/gallery-display.ts';
import type { GenerationCardSchema } from '#src/features/generations/model/gallery-views.ts';
import { deletionRequest } from '#src/features/generations/ui/deletion-flow.tsx';
import { FavoriteToggle } from '#src/features/generations/ui/favorite-toggle/favorite-toggle.tsx';

import styles from '#src/features/generations/ui/generation-card-actions/generation-card-actions.module.css';

/**
 * Props of {@link GenerationCardActions}: the card whose actions it shows.
 */
interface GenerationCardActionsProps {
  readonly card: typeof GenerationCardSchema.Type;
}

/**
 * The card's view link, the star of a single generation and the delete button.
 */
export const GenerationCardActions = (handle: Handle<GenerationCardActionsProps>) => {
  const requestDeletion = deletionRequest(handle, () => {
    return cardDeletion(handle.props.card);
  });

  return () => {
    const { card } = handle.props;

    return (
      <div class={styles.actions}>
        {card.viewUrl !== undefined && (
          <a class={styles.view} data-rmx-prefetch="intent" href={card.viewUrl}>
            {viewLabel(card)}
          </a>
        )}
        <span class={styles.tools}>
          {Option.match(cardFavorite(card), {
            onNone: Function.constNull,
            onSome: (generation) => {
              return <FavoriteToggle generation={generation} />;
            },
          })}
          <button aria-label={deleteLabel(card)} class={styles.delete} mix={requestDeletion} title="Delete generation" type="button">
            <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
              <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7" />
            </svg>
          </button>
        </span>
      </div>
    );
  };
};
