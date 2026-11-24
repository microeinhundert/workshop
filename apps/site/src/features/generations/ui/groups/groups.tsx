import { useQuery } from '@studio/ui/lib/component-atoms.ts';
import { Option, Struct } from 'effect';
import { AsyncResult, type Hydration } from 'effect/reactivity';
import { clientEntry, type Handle } from 'remix/component';

import { isEmptyCollection } from '#src/features/generations/model/gallery-display.ts';
import type { GalleryPosition } from '#src/features/generations/model/gallery-views.ts';
import { EMPTY_GROUPS_COPY, groupsCount } from '#src/features/generations/model/group-folders.ts';
import { GalleryEmptyState } from '#src/features/generations/ui/gallery-empty-state/gallery-empty-state.tsx';
import { GroupsContent } from '#src/features/generations/ui/groups-content/groups-content.tsx';
import { groupsQuery } from '#src/shared/rpc/studio-queries.ts';
import { studioClientEntry } from '#src/shared/ui/client-entry.ts';
import { PageFrame } from '#src/shared/ui/page-frame/page-frame.tsx';
import { PageTopbar } from '#src/shared/ui/page-topbar/page-topbar.tsx';

/**
 * Props of {@link GroupsPage}: the query results the server loaded for it and the position its page starts at.
 */
interface GroupsProps {
  readonly hydration: readonly Hydration.DehydratedAtom[];
  readonly position: GalleryPosition;
}

/**
 * The query of the groups page the props name.
 */
const pageQuery = (props: GroupsProps) => {
  return groupsQuery.atom(props.position);
};

/**
 * The groups page: one folder per group, newest first, each opening the group's page.
 */
const GroupsPage = (handle: Handle<GroupsProps>) => {
  const groups = useQuery(handle, pageQuery, Struct.get('hydration'));

  return () => {
    const result = groups();

    return (
      <PageFrame
        content={(page) => {
          return <GroupsContent page={page} position={handle.props.position} />;
        }}
        empty={{
          placeholder: <GalleryEmptyState copy={EMPTY_GROUPS_COPY} />,
          when: isEmptyCollection,
        }}
        heading={<PageTopbar facts={Option.getOrNull(Option.map(AsyncResult.value(result), groupsCount))} title="Groups" />}
        result={result}
      />
    );
  };
};

/**
 * The groups page, hydrated in the browser from the Studio client bundle.
 */
export const Groups = clientEntry(studioClientEntry('Groups'), GroupsPage);
