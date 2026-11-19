import { Function, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { clientEntry, type Handle } from 'remix/component';

import { DeletionTargetSchema } from '@/features/generations/model/deletion-target';
import { latestGroupState } from '@/features/generations/model/group-display';
import { DeleteDialog } from '@/features/generations/ui/delete-dialog';
import { GroupContent } from '@/features/generations/ui/group-content';
import { useDeletionSelection } from '@/features/generations/ui/use-deletion-selection';
import { failureNotice, type GroupProps, useGroupProgress } from '@/features/generations/ui/use-group-progress';
import { studioRoutes } from '@/shared/routes/studio-routes';
import { studioClientEntry } from '@/shared/ui/client-entry';
import { type ComponentProgram, navigateTo } from '@/shared/ui/component-programs';
import { Workspace } from '@/shared/ui/workspace';

import styles from '@/features/generations/ui/group.module.css';

/**
 * What follows a deletion on the group page: deleting the whole group returns to the gallery, deleting a member
 * closes the dialog.
 */
const afterDeletion = (close: ComponentProgram) => {
  return DeletionTargetSchema.match({
    Generation: Function.constant(close),
    Group: () => {
      return navigateTo(studioRoutes.pages.generations.href());
    },
  });
};

/**
 * The page for one generation group, following member progress automatically while generation runs. Deleting a
 * member refreshes the group in place; deleting the group returns to the gallery.
 */
const GroupPage = (handle: Handle<GroupProps>) => {
  const { progress, refresh, saved } = useGroupProgress(handle);
  const selection = useDeletionSelection(handle);
  const deleted = afterDeletion(selection.close);

  return () => {
    const live = progress();

    const failure = Option.orElse(AsyncResult.error(live), () => {
      return AsyncResult.error(saved());
    });

    return (
      <Workspace>
        {Option.match(latestGroupState(saved(), live), {
          onNone: () => {
            return (
              <p class={styles.notice} id="notice">
                {failureNotice(failure)}
              </p>
            );
          },
          onSome: (group) => {
            return <GroupContent busy={live.waiting} failure={failure} group={group} onDelete={selection.open} onRefresh={refresh} />;
          },
        })}
        <DeleteDialog onClose={selection.close} onDeleted={deleted} selected={selection.read()} />
      </Workspace>
    );
  };
};

/**
 * The group page, hydrated in the browser from the Studio client bundle.
 */
export const Group = clientEntry(studioClientEntry('Group'), GroupPage);
