import { Option } from 'effect';
import type { Handle } from 'remix/component';

import { itemStatusNote, previewUrl } from '@/features/generations/model/group-display';
import type { GroupItemSchema } from '@/features/generations/model/group-views';
import { PreviewImage } from '@/shared/ui/preview-image';

import styles from '@/features/generations/ui/group-item-preview.module.css';

/**
 * The member's preview image, or explanatory text when it has none or the preview failed to load.
 */
export const GroupItemPreview = (handle: Handle<{ readonly item: typeof GroupItemSchema.Type }>) => {
  return () => {
    const { item } = handle.props;

    return (
      <div class={styles.preview}>
        <PreviewImage alt={`Generated composition ${item.index}`} placeholder={itemStatusNote(item)} src={Option.getOrUndefined(previewUrl(item))} variant="detail" />
      </div>
    );
  };
};
