import { Option } from 'effect';
import { Atom } from 'effect/reactivity';
import { type Handle, on } from 'remix/component';

import { isDeletable, itemStatusNote, previewUrl } from '@/features/generations/model/group-display';
import type { GroupItemSchema } from '@/features/generations/model/group-views';
import { previewSourceSet } from '@/shared/lib/preview-images';
import { useState } from '@/shared/ui/component-atoms';
import { action } from '@/shared/ui/component-effects';

/**
 * A member of a generation group.
 */
type GroupItem = typeof GroupItemSchema.Type;

/**
 * Props of one member card: the member and what deleting it asks for.
 */
interface GroupItemProps {
  readonly item: GroupItem;
  readonly onDelete: (item: GroupItem) => void;
}

/**
 * Responsive `sizes` for member previews, matching the group grid's column widths.
 */
const DETAIL_PREVIEW_SIZES = 'auto, (max-width: 760px) calc(100vw - 44px), (max-width: 1100px) calc((100vw - 300px) / 2), 500px';

/**
 * The member's preview image, or explanatory text when it has none or the preview failed to load.
 */
const itemPreview = (item: GroupItem, unavailable: boolean, onError: () => void) => {
  if (unavailable) {
    return 'Preview unavailable. You can still download the original.';
  }

  return Option.match(previewUrl(item), {
    onNone: () => {
      return itemStatusNote(item);
    },
    onSome: (url) => {
      return <img alt={`Generated composition ${item.index}`} decoding="async" loading="lazy" mix={on('error', onError)} sizes={DETAIL_PREVIEW_SIZES} src={url} srcset={previewSourceSet(url, 'detail')} />;
    },
  });
};

/**
 * The member's download link and delete button, each shown only when it applies.
 */
const itemActions = (handle: Handle<GroupItemProps>) => {
  const { item } = handle.props;

  return (
    <div class="item-actions">
      {item.download_url !== undefined && (
        <a class="button button-primary" download href={item.download_url}>
          Download original
        </a>
      )}
      {isDeletable(item) && (
        <button
          aria-label={`Delete image ${item.index}`}
          class="text-button"
          mix={on('click', () => {
            handle.props.onDelete(item);
          })}
          type="button"
        >
          Delete image
        </button>
      )}
    </div>
  );
};

/**
 * One member card with its status, preview and actions, falling back to text when its preview fails to load.
 */
export const GroupItemView = (handle: Handle<GroupItemProps>) => {
  const unavailable = useState(handle, false);

  const markUnavailable = action(handle, () => {
    return Atom.set(unavailable.atom, true);
  });

  return () => {
    const { item } = handle.props;

    return (
      <article class="group-item">
        <div class="item-heading">
          <h2>Image {item.index}</h2>
          <span class="state-pill">{item.status}</span>
        </div>
        <div class="item-preview">{itemPreview(item, unavailable.read(), markUnavailable)}</div>
        {itemActions(handle)}
      </article>
    );
  };
};
