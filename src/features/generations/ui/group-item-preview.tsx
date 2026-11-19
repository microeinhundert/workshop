import { Option } from 'effect';
import { Atom } from 'effect/reactivity';
import type { Handle } from 'remix/component';

import { itemStatusNote, previewUrl } from '@/features/generations/model/group-display';
import type { GroupItemSchema } from '@/features/generations/model/group-views';
import { previewSourceSet } from '@/shared/lib/preview-images';
import { useState } from '@/shared/ui/component-atoms';
import { onEvent } from '@/shared/ui/component-programs';

import styles from '@/features/generations/ui/group-item-preview.module.css';

/**
 * Responsive `sizes` for member previews, matching the group grid's column widths.
 */
const DETAIL_PREVIEW_SIZES = 'auto, (max-width: 760px) calc(100vw - 44px), (max-width: 1100px) calc((100vw - 300px) / 2), 500px';

/**
 * The member's preview image, or explanatory text when it has none or the preview failed to load.
 */
export const GroupItemPreview = (handle: Handle<{ readonly item: typeof GroupItemSchema.Type }>) => {
  const unavailable = useState(handle, false);

  const markUnavailable = onEvent(handle, 'error', () => {
    return Atom.set(unavailable.atom, true);
  });

  return () => {
    const { item } = handle.props;

    if (unavailable.read()) {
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
              <img alt={`Generated composition ${item.index}`} class={styles.image} decoding="async" loading="lazy" mix={markUnavailable} sizes={DETAIL_PREVIEW_SIZES} src={url} srcset={previewSourceSet(url, 'detail')} />
            );
          },
        })}
      </div>
    );
  };
};
