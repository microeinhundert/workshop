import { Button } from '@studio/ui/components/button/button.tsx';
import { PageHeading } from '@studio/ui/components/page-heading/page-heading.tsx';
import type { Handle } from 'remix/component';

import { groupDeletion } from '#src/features/generations/model/deletion-target.ts';
import { groupSummary } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { deletionRequest } from '#src/features/generations/ui/deletion-flow.tsx';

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
