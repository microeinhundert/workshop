import { Option } from 'effect';
import type { Handle } from 'remix/component';

import { itemStatusNote, previewUrl } from '@/features/generations/model/group-display';
import type { GroupItemSchema } from '@/features/generations/model/group-views';
import { previewSourceSet } from '@/shared/lib/preview-images';
import { useLoadFailure } from '@/shared/ui/load-failure';

import styles from '@/features/generations/ui/group-item-preview.module.css';

/**
 * Responsive `sizes` for member previews, matching the group grid's column widths.
 */
const DETAIL_PREVIEW_SIZES = 'auto, (max-width: 760px) calc(100vw - 44px), (max-width: 1100px) calc((100vw - 300px) / 2), 500px';

/**
 * The member's preview image, or explanatory text when it has none or the preview failed to load.
 */
export const GroupItemPreview = (handle: Handle<{ readonly item: typeof GroupItemSchema.Type }>) => {
  const { failed, markFailed } = useLoadFailure(handle);

  return () => {
    const { item } = handle.props;

    if (failed()) {
      return <div class={styles.preview}>Preview unavailable. You can still download the original.</div>;
    }

    return (
      <div class={styles.preview}>
        {Option.match(previewUrl(item), {
          onNone: () => {
            return itemStatusNote(item);
          },
          onSome: (url) => {
            return (
              <img alt={`Generated composition ${item.index}`} class={styles.image} decoding="async" loading="lazy" mix={markFailed} sizes={DETAIL_PREVIEW_SIZES} src={url} srcset={previewSourceSet(url, 'detail')} />
            );
          },
        })}
      </div>
    );
  };
};
