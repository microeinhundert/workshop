import type { Handle } from 'remix/component';

import { emptyCollectionCopy } from '#src/features/generations/model/gallery-display.ts';
import type { GalleryFilterSchema } from '#src/features/generations/model/gallery-views.ts';

import styles from '#src/features/generations/ui/gallery-empty-state/gallery-empty-state.module.css';

/**
 * Props of {@link GalleryEmptyState}: the filter of the generations the empty page shows, if any.
 */
interface GalleryEmptyStateProps {
  readonly filter?: typeof GalleryFilterSchema.Type | undefined;
}

/**
 * The placeholder shown while the collection, or the favorites, is empty.
 */
export const GalleryEmptyState = (handle: Handle<GalleryEmptyStateProps>) => {
  return () => {
    const copy = emptyCollectionCopy(handle.props.filter);

    return (
      <section class={styles.empty} id="empty-state">
        <span aria-hidden="true" class={styles.symbol}>
          ✳
        </span>
        <h2 class={styles.title}>{copy.title}</h2>
        <p class={styles.text}>{copy.text}</p>
        <span class={styles.note}>{copy.note}</span>
      </section>
    );
  };
};
