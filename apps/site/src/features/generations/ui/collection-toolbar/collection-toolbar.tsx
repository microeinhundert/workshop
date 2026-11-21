import { Eyebrow } from '@studio/ui/components/eyebrow/eyebrow.tsx';
import type { Handle } from 'remix/component';

import { collectionNotice } from '#src/features/generations/model/gallery-display.ts';
import type { GalleryPageSchema } from '#src/features/generations/model/gallery-views.ts';

import styles from '#src/features/generations/ui/collection-toolbar/collection-toolbar.module.css';

/**
 * The toolbar above the grid: how many generations the page lists and whether more exist.
 */
export const CollectionToolbar = (
  handle: Handle<{
    readonly page: typeof GalleryPageSchema.Type;
  }>,
) => {
  return () => {
    const { page } = handle.props;

    return (
      <div class={styles.toolbar}>
        <Eyebrow text="ALL GENERATIONS" />
        <output class={styles.notice} id="notice">
          {collectionNotice(page.generations.length, page.nextCursor)}
        </output>
      </div>
    );
  };
};
