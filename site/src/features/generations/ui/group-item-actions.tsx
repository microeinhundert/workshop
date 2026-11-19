import type { Handle } from 'remix/component';

import { generationDeletion } from '@/features/generations/model/deletion-target';
import { isDeletable } from '@/features/generations/model/group-display';
import type { GroupItemSchema } from '@/features/generations/model/group-views';
import { deletionRequest } from '@/features/generations/ui/deletion-flow';
import { Button, ButtonLink } from '@/shared/ui/button';

import styles from '@/features/generations/ui/group-item-actions.module.css';

/**
 * Props of {@link GroupItemActions}: the member whose actions it shows.
 */
interface GroupItemActionsProps {
  readonly item: typeof GroupItemSchema.Type;
}

/**
 * The member's download link and delete button, each shown only when it applies.
 */
export const GroupItemActions = (handle: Handle<GroupItemActionsProps>) => {
  const requestDeletion = deletionRequest(handle, () => {
    return generationDeletion(handle.props.item);
  });

  return () => {
    const { item } = handle.props;

    return (
      <div class={styles.actions}>
        {item.download_url !== undefined && (
          <ButtonLink download href={item.download_url} variant="primary">
            Download original
          </ButtonLink>
        )}
        {isDeletable(item) && (
          <Button aria-label={`Delete image ${item.index}`} mix={requestDeletion} type="button" variant="text">
            Delete image
          </Button>
        )}
      </div>
    );
  };
};
