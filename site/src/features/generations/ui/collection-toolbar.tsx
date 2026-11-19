import { Option } from 'effect';
import type { Handle } from 'remix/component';

import { collectionNotice } from '@/features/generations/model/gallery-display';
import type { GalleryPageSchema } from '@/features/generations/model/gallery-views';
import { presentText } from '@/shared/lib/text';
import { type CallFailure, callFailureMessage } from '@/shared/rpc/studio-client';
import { Eyebrow } from '@/shared/ui/eyebrow';

import styles from '@/features/generations/ui/collection-toolbar.module.css';

/**
 * Props of {@link CollectionToolbar}: why the gallery could not be updated, if it could not, and the page it shows.
 */
interface CollectionToolbarProps {
  readonly failure: Option.Option<CallFailure>;
  readonly page: typeof GalleryPageSchema.Type;
}

/**
 * The toolbar above the grid: why the gallery could not be updated, or how many generations it lists.
 */
export const CollectionToolbar = (handle: Handle<CollectionToolbarProps>) => {
  return () => {
    const { failure, page } = handle.props;

    const notice = Option.match(failure, {
      onNone: () => {
        return collectionNotice(page.generations.length, presentText(page.next_cursor));
      },
      onSome: callFailureMessage,
    });

    return (
      <div class={styles.toolbar}>
        <Eyebrow text="ALL GENERATIONS" />
        <p aria-live="polite" class={styles.notice} id="notice" role="status">
          {notice}
        </p>
      </div>
    );
  };
};
