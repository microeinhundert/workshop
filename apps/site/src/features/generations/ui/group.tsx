import { clientEntry, type Handle } from 'remix/component';

import { latestGroupResult } from '#src/features/generations/model/group-display.ts';
import { DeletionFlow } from '#src/features/generations/ui/deletion-flow.tsx';
import { GroupContent } from '#src/features/generations/ui/group-content/group-content.tsx';
import { type GroupProps, useGroupProgress } from '#src/features/generations/ui/use-group-progress.ts';
import { studioClientEntry } from '#src/shared/ui/client-entry.ts';
import { PAGE_TOPLINE, PageFrame } from '#src/shared/ui/page-frame/page-frame.tsx';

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
          topline={PAGE_TOPLINE.Back({
            privacy: 'Private generation group',
          })}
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
