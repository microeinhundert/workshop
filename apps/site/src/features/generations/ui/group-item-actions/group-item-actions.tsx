import { Button, ButtonLink } from '@studio/ui/components/button/button.tsx';
import type { Handle } from 'remix/component';

import { generationDeletion } from '#src/features/generations/model/deletion-target.ts';
import { isLiveMember } from '#src/features/generations/model/group-display.ts';
import type { GroupItemSchema } from '#src/features/generations/model/group-views.ts';
import { deletionRequest } from '#src/features/generations/ui/deletion-flow.tsx';
import { FavoriteToggle } from '#src/features/generations/ui/favorite-toggle/favorite-toggle.tsx';

import styles from '#src/features/generations/ui/group-item-actions/group-item-actions.module.css';

/**
 * Props of {@link GroupItemActions}: the member whose actions it shows.
 */
interface GroupItemActionsProps {
  readonly item: typeof GroupItemSchema.Type;
}

/**
 * The member's download link, star and delete button, each shown only when it applies.
 */
export const GroupItemActions = (handle: Handle<GroupItemActionsProps>) => {
  const requestDeletion = deletionRequest(handle, () => {
    return generationDeletion(handle.props.item);
  });

  return () => {
    const { item } = handle.props;

    return (
      <div class={styles.actions}>
        {item.downloadUrl !== undefined && (
          <ButtonLink download href={item.downloadUrl} variant="primary">
            Download original
          </ButtonLink>
        )}
        {isLiveMember(item) && <FavoriteToggle generation={item} />}
        {isLiveMember(item) && (
          <Button aria-label={`Delete image ${item.index}`} mix={requestDeletion} type="button" variant="text">
            Delete image
          </Button>
        )}
      </div>
    );
  };
};
