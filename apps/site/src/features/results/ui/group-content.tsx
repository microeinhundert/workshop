import type { ComponentProgram } from '@studio/ui/lib/component-programs.ts';
import type { Handle } from 'remix/component';

import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { groupImages } from '#src/features/results/model/group-images.ts';
import { GroupComposition } from '#src/features/results/ui/group-composition/group-composition.remix.tsx';
import { GroupHero } from '#src/features/results/ui/group-hero/group-hero.remix.tsx';
import { ImageGrid } from '#src/features/results/ui/image-grid/image-grid.remix.tsx';
import { PageInset } from '#src/shared/ui/page-inset/page-inset.remix.tsx';

/**
 * Props of {@link GroupContent}: the group it shows, whether its status is being refreshed, and what refreshing it
 * does.
 */
interface GroupContentProps {
  readonly busy: boolean;
  readonly group: typeof GroupStateSchema.Type;
  readonly onRefresh: ComponentProgram;
}

/**
 * A loaded group in one column, centered on wide screens: its hero with the action that adds images and where the
 * group stands, its images, newest first, in a grid that opens the viewer, and the composition they share.
 */
export const GroupContent = (handle: Handle<GroupContentProps>) => {
  return () => {
    const { busy, group, onRefresh } = handle.props;

    return (
      <>
        <GroupHero busy={busy} group={group} onRefresh={onRefresh} />
        <PageInset width="column">
          <ImageGrid byDay={false} images={groupImages(group)} layout="column" />
        </PageInset>
        <GroupComposition group={group} />
      </>
    );
  };
};
