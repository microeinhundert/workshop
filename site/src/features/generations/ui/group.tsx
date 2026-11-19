import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { clientEntry, type Handle } from 'remix/component';

import { latestGroupState } from '@/features/generations/model/group-display';
import { DeletionFlow } from '@/features/generations/ui/deletion-flow';
import { GroupContent } from '@/features/generations/ui/group-content';
import { failureNotice, type GroupProps, useGroupProgress } from '@/features/generations/ui/use-group-progress';
import { studioClientEntry } from '@/shared/ui/client-entry';
import { Workspace } from '@/shared/ui/workspace';

import styles from '@/features/generations/ui/group.module.css';

/**
 * The page for one generation group, following member progress automatically while generation runs. Deleting a
 * member refreshes the group in place; deleting the group returns to the gallery.
 */
const GroupPage = (handle: Handle<GroupProps>) => {
  const { progress, refresh, saved } = useGroupProgress(handle);

  return () => {
    const live = progress();

    const failure = Option.orElse(AsyncResult.error(live), () => {
      return AsyncResult.error(saved());
    });

    return (
      <Workspace>
        <DeletionFlow page="group">
          {Option.match(latestGroupState(saved(), live), {
            onNone: () => {
              return (
                <p class={styles.notice} id="notice">
                  {failureNotice(failure)}
                </p>
              );
            },
            onSome: (group) => {
              return <GroupContent busy={live.waiting} failure={failure} group={group} onRefresh={refresh} />;
            },
          })}
        </DeletionFlow>
      </Workspace>
    );
  };
};

/**
 * The group page, hydrated in the browser from the Studio client bundle.
 */
export const Group = clientEntry(studioClientEntry('Group'), GroupPage);
