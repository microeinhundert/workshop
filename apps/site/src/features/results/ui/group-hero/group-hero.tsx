import { TrashIcon } from '@studio/icons/trash.tsx';
import { Eyebrow } from '@studio/ui/components/eyebrow/eyebrow.tsx';
import type { ComponentProgram } from '@studio/ui/lib/component-programs.ts';
import { Array } from 'effect';
import type { Handle } from 'remix/component';

import { groupDeletion } from '#src/features/generations/model/deletion-target.ts';
import { acceptsAdditions, groupSummary, groupTitle } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { deletionRequest } from '#src/features/generations/ui/deletion-flow.tsx';
import { GroupAddition } from '#src/features/generations/ui/group-addition/group-addition.tsx';
import { GroupStatus } from '#src/features/generations/ui/group-status/group-status.tsx';
import { groupCoverImages } from '#src/features/results/model/group-cover.ts';
import { GroupCover } from '#src/features/results/ui/group-cover/group-cover.tsx';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { PageTopbarBack } from '#src/shared/ui/page-topbar/page-topbar.tsx';

import styles from '#src/features/results/ui/group-hero/group-hero.module.css';

/**
 * Props of {@link GroupHero}: the group it introduces, whether its status is being refreshed, and what refreshing it
 * does.
 */
interface GroupHeroProps {
  readonly busy: boolean;
  readonly group: typeof GroupStateSchema.Type;
  readonly onRefresh: ComponentProgram;
}

/**
 * The bar across the top of a group's hero: the way back to the groups, and a round glass button of a waste bin that deletes the
 * whole group, named for screen readers.
 */
const GroupHeroBar = (handle: Handle<Pick<GroupHeroProps, 'group'>>) => {
  const requestDeletion = deletionRequest(handle, () => {
    return groupDeletion(handle.props.group);
  });

  return () => {
    return (
      <div class={styles.bar}>
        <PageTopbarBack href={studioRoutes.pages.groups.href()} />
        <button aria-label="Delete group" class={styles.delete} id="delete-group" mix={requestDeletion} title="Delete group" type="button">
          <TrashIcon />
        </button>
      </div>
    );
  };
};

/**
 * The head of a group's page: a cover of the group's newest images that fades into the page, with the way back to the
 * groups and deleting the whole group over its top and the group's title, which counts its images, and its summary over
 * its foot, the cover shrinking to the heading while no image is finished; below it, the action that adds paid images to the group, unless the group was deleted, and where the group
 * stands.
 */
export const GroupHero = (handle: Handle<GroupHeroProps>) => {
  return () => {
    const { busy, group, onRefresh } = handle.props;
    const images = groupCoverImages(group);

    return (
      <header class={styles.hero}>
        <div class={styles.stage} data-covered={Array.isReadonlyArrayNonEmpty(images) || undefined}>
          <div class={styles.backdrop}>
            <GroupCover images={images} />
          </div>
          <GroupHeroBar group={group} />
          <div class={styles.heading}>
            <Eyebrow text="Group" />
            <h1>{groupTitle(group)}</h1>
            <p class={styles.summary} id="group-summary">
              {groupSummary(group)}
            </p>
          </div>
        </div>
        <div class={styles.actions}>
          {acceptsAdditions(group) && <GroupAddition group={group} onAdded={onRefresh} />}
          <GroupStatus busy={busy} group={group} onRefresh={onRefresh} />
        </div>
      </header>
    );
  };
};
