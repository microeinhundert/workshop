import { RepeatIcon } from '@studio/icons/repeat.tsx';
import { TrashIcon } from '@studio/icons/trash.tsx';
import { Eyebrow } from '@studio/ui/components/eyebrow/eyebrow.tsx';
import { IconButton } from '@studio/ui/components/icon-button/icon-button.tsx';
import { type ComponentProgram, onEvent } from '@studio/ui/lib/component-programs.ts';
import { Array } from 'effect';
import type { Handle } from 'remix/component';

import { groupDeletion } from '#src/features/generations/model/deletion-target.ts';
import { acceptsAdditions, groupSummary, groupTitle } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { deletionRequest } from '#src/features/generations/ui/deletion-flow.tsx';
import { GroupAddition } from '#src/features/generations/ui/group-addition.remix.tsx';
import { GroupStatus } from '#src/features/generations/ui/group-status/group-status.remix.tsx';
import { groupCoverImages } from '#src/features/results/model/group-cover.ts';
import { GroupCover } from '#src/features/results/ui/group-cover/group-cover.remix.tsx';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { PageInset } from '#src/shared/ui/page-inset/page-inset.remix.tsx';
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
 * The bar across the top of a group's hero: the way back to the groups, and on the right the round glass buttons that
 * add images to the group, unless it was deleted, delete the whole group, and refresh where the group stands, unless
 * an update is running, each named for screen readers.
 */
const GroupHeroBar = (handle: Handle<GroupHeroProps>) => {
  const refresh = onEvent(handle, 'click', () => {
    return handle.props.onRefresh;
  });

  const requestDeletion = deletionRequest(handle, () => {
    return groupDeletion(handle.props.group);
  });

  return () => {
    const { busy, group, onRefresh } = handle.props;

    return (
      <div class={styles.bar}>
        <PageTopbarBack href={studioRoutes.pages.groups.href()} />
        <div class={styles.controls}>
          {acceptsAdditions(group) && <GroupAddition group={group} onAdded={onRefresh} />}
          <IconButton id="delete-group" label="Delete group" mix={requestDeletion} tone="danger" type="button">
            <TrashIcon />
          </IconButton>
          <IconButton disabled={busy} id="refresh" label="Refresh status" mix={refresh} type="button">
            <RepeatIcon />
          </IconButton>
        </div>
      </div>
    );
  };
};

/**
 * The head of a group's page: a cover of the group's newest images that fades into the page edge to edge, and in the
 * page's centered column the way back, adding images, deleting and refreshing the group at its top and at its foot the
 * group's title, which counts its images, its summary and, while there is something to say, where the group stands;
 * the cover shrinks to the bar and the heading while no image is finished.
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
          <PageInset width="column">
            <div class={styles.frame}>
              <GroupHeroBar busy={busy} group={group} onRefresh={onRefresh} />
              <div class={styles.heading}>
                <Eyebrow text="Group" />
                <h1>{groupTitle(group)}</h1>
                <p class={styles.summary} id="group-summary">
                  {groupSummary(group)}
                </p>
                <GroupStatus group={group} />
              </div>
            </div>
          </PageInset>
        </div>
      </header>
    );
  };
};
