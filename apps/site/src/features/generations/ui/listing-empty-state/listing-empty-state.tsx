import type { Handle } from 'remix/component';

import type { EmptyListingCopy } from '#src/features/generations/model/listing-display.ts';

import styles from '#src/features/generations/ui/listing-empty-state/listing-empty-state.module.css';

/**
 * Props of {@link ListingEmptyState}: what the empty listing says.
 */
interface ListingEmptyStateProps {
  readonly copy: EmptyListingCopy;
}

/**
 * The placeholder shown while a listing, such as the library, its favorites or the groups, is empty.
 */
export const ListingEmptyState = (handle: Handle<ListingEmptyStateProps>) => {
  return () => {
    const { copy } = handle.props;

    return (
      <section class={styles.empty} id="empty-state">
        <span aria-hidden="true" class={styles.symbol}>
          ✦
        </span>
        <h2 class={styles.title}>{copy.title}</h2>
        <p class={styles.text}>{copy.text}</p>
        <span class={styles.note}>{copy.note}</span>
      </section>
    );
  };
};
