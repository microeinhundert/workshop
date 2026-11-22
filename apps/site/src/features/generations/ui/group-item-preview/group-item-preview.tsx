import { Option } from 'effect';
import type { Handle } from 'remix/component';

import { itemStatusNote, previewUrl } from '#src/features/generations/model/group-display.ts';
import type { GroupItemSchema } from '#src/features/generations/model/group-views.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

/**
 * The member's preview image, or explanatory text when it has none or the preview failed to load.
 */
export const GroupItemPreview = (
  handle: Handle<{
    readonly item: typeof GroupItemSchema.Type;
  }>,
) => {
  return () => {
    const { item } = handle.props;

    return <PreviewImage alt={`Generated composition ${item.index}`} placeholder={itemStatusNote(item)} src={Option.getOrUndefined(previewUrl(item))} variant="detail" />;
  };
};
