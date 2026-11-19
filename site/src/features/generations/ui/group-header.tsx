import type { Handle } from 'remix/component';

import { groupDeletion } from '@/features/generations/model/deletion-target';
import { groupSummary } from '@/features/generations/model/group-display';
import type { GroupStateSchema } from '@/features/generations/model/group-views';
import { deletionRequest } from '@/features/generations/ui/deletion-flow';
import { Button } from '@/shared/ui/button';
import { PageHeading } from '@/shared/ui/page-heading';

/**
 * Props of {@link GroupHeader}: the group it heads.
 */
interface GroupHeaderProps {
  readonly group: typeof GroupStateSchema.Type;
}

/**
 * The page heading with the group summary and the button that deletes the whole group.
 */
export const GroupHeader = (handle: Handle<GroupHeaderProps>) => {
  const requestDeletion = deletionRequest(handle, () => {
    return groupDeletion(handle.props.group);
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
