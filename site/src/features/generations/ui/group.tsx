import { clientEntry, type Handle } from 'remix/component';

import { latestGroupResult } from '@/features/generations/model/group-display';
import { DeletionFlow } from '@/features/generations/ui/deletion-flow';
import { GroupContent } from '@/features/generations/ui/group-content';
import { type GroupProps, useGroupProgress } from '@/features/generations/ui/use-group-progress';
import { studioClientEntry } from '@/shared/ui/client-entry';
import { PAGE_TOPLINE, PageFrame } from '@/shared/ui/page-frame';

/**
 * The page for one generation group, following member progress automatically while generation runs. Deleting a
 * member refreshes the group in place; deleting the group returns to the gallery.
 */
const GroupPage = (handle: Handle<GroupProps>) => {
  const { progress, refresh, saved } = useGroupProgress(handle);

  return () => {
    const live = progress();

    return (
      <DeletionFlow page="group">
        <PageFrame
          content={(group) => {
            return <GroupContent busy={live.waiting} group={group} onRefresh={refresh} />;
          }}
          result={latestGroupResult(saved(), live)}
          topline={PAGE_TOPLINE.Back({ privacy: 'Private generation group' })}
          width="library"
        />
      </DeletionFlow>
    );
  };
};

/**
 * The group page, hydrated in the browser from the Studio client bundle.
 */
export const Group = clientEntry(studioClientEntry('Group'), GroupPage);
