import type { Handle } from 'remix/component';

import { type DeletionTarget, generationDeletion } from '@/features/generations/model/deletion-target';
import { isDeletable } from '@/features/generations/model/group-display';
import type { GroupItemSchema } from '@/features/generations/model/group-views';
import { Button, ButtonLink } from '@/shared/ui/button';
import { type ComponentProgram, onEvent } from '@/shared/ui/component-programs';

import styles from '@/features/generations/ui/group-item-actions.module.css';

/**
 * Props of {@link GroupItemActions}: the member and the program that asks to delete it.
 */
interface GroupItemActionsProps {
  readonly item: typeof GroupItemSchema.Type;
  readonly onDelete: (target: DeletionTarget) => ComponentProgram;
}

/**
 * The member's download link and delete button, each shown only when it applies.
 */
export const GroupItemActions = (handle: Handle<GroupItemActionsProps>) => {
  const requestDeletion = onEvent(handle, 'click', () => {
    return handle.props.onDelete(generationDeletion(handle.props.item));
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
