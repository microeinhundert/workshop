import { Eyebrow } from '@studio/ui/components/eyebrow/eyebrow.tsx';
import type { Handle } from 'remix/component';

import { collectionLabel, collectionNotice } from '#src/features/generations/model/gallery-display.ts';
import type { GalleryFilterSchema, GalleryPageSchema } from '#src/features/generations/model/gallery-views.ts';

import styles from '#src/features/generations/ui/collection-toolbar/collection-toolbar.module.css';

/**
 * The toolbar above the grid: which generations the page shows, how many it lists and whether more exist.
 */
export const CollectionToolbar = (
  handle: Handle<{
    readonly filter?: typeof GalleryFilterSchema.Type | undefined;
    readonly page: typeof GalleryPageSchema.Type;
  }>,
) => {
  return () => {
    const { filter, page } = handle.props;

    return (
      <div class={styles.toolbar}>
        <Eyebrow text={collectionLabel(filter)} />
        <output class={styles.notice} id="notice">
          {collectionNotice(page.generations.length, page.nextCursor)}
        </output>
      </div>
    );
  };
};
