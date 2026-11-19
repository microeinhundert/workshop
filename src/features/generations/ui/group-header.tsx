import type { Handle } from 'remix/component';

import { type DeletionTarget, groupDeletion } from '@/features/generations/model/deletion-target';
import { groupSummary } from '@/features/generations/model/group-display';
import type { GroupStateSchema } from '@/features/generations/model/group-views';
import { Button } from '@/shared/ui/button';
import { type ComponentProgram, onEvent } from '@/shared/ui/component-programs';
import { PageHeading } from '@/shared/ui/page-heading';

/**
 * Props of {@link GroupHeader}: the group and the program that asks to delete it.
 */
interface GroupHeaderProps {
  readonly group: typeof GroupStateSchema.Type;
  readonly onDelete: (target: DeletionTarget) => ComponentProgram;
}

/**
 * The page heading with the group summary and the button that deletes the whole group.
 */
export const GroupHeader = (handle: Handle<GroupHeaderProps>) => {
  const requestDeletion = onEvent(handle, 'click', () => {
    return handle.props.onDelete(groupDeletion(handle.props.group));
  });

  return () => {
    return (
      <PageHeading eyebrow="ONE IDEA. MORE POSSIBILITIES." intro={groupSummary(handle.props.group)} introId="group-summary" title="Your generation group">
        <Button id="delete-group" mix={requestDeletion} type="button" variant="secondary">
          Delete group
        </Button>
      </PageHeading>
    );
  };
};
