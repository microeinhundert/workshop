import type { Handle } from 'remix/component';

import { collectionNotice } from '@/features/generations/model/gallery-display';
import type { GalleryPageSchema } from '@/features/generations/model/gallery-views';
import { Eyebrow } from '@/shared/ui/eyebrow';

import styles from '@/features/generations/ui/collection-toolbar.module.css';

/**
 * The toolbar above the grid: how many generations the page lists and whether more exist.
 */
export const CollectionToolbar = (handle: Handle<{ readonly page: typeof GalleryPageSchema.Type }>) => {
  return () => {
    const { page } = handle.props;

    return (
      <div class={styles.toolbar}>
        <Eyebrow text="ALL GENERATIONS" />
        <output aria-live="polite" class={styles.notice} id="notice">
          {collectionNotice(page.generations.length, page.nextCursor)}
        </output>
      </div>
    );
  };
};
