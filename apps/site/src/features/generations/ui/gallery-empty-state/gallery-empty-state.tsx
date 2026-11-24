import type { Handle } from 'remix/component';

import type { EmptyCollectionCopy } from '#src/features/generations/model/gallery-display.ts';

import styles from '#src/features/generations/ui/gallery-empty-state/gallery-empty-state.module.css';

/**
 * Props of {@link GalleryEmptyState}: what the empty listing says.
 */
interface GalleryEmptyStateProps {
  readonly copy: EmptyCollectionCopy;
}

/**
 * The placeholder shown while the collection, or the favorites, is empty.
 */
export const GalleryEmptyState = (handle: Handle<GalleryEmptyStateProps>) => {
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
