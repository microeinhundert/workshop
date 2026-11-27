import { GroupsIcon } from '@studio/icons/groups.tsx';
import { ButtonLink } from '@studio/ui/components/button/button.tsx';
import { useQuery } from '@studio/ui/lib/component-atoms.ts';
import { Option, Struct } from 'effect';
import { AsyncResult, type Hydration } from 'effect/reactivity';
import { clientEntry, type Handle } from 'remix/component';

import { EMPTY_GROUPS_COPY, groupsCount } from '#src/features/generations/model/group-folders.ts';
import { isEmptyListing } from '#src/features/generations/model/listing-display.ts';
import type { ListingStart } from '#src/features/generations/model/listing-start.ts';
import { GroupsContent } from '#src/features/generations/ui/groups-content/groups-content.tsx';
import { ListingEmptyState } from '#src/features/generations/ui/listing-empty-state/listing-empty-state.remix.tsx';
import { libraryPageHref } from '#src/features/generations/ui/listing-pages.ts';
import { ListingSkeleton } from '#src/features/generations/ui/listing-skeleton/listing-skeleton.tsx';
import { groupsQuery } from '#src/shared/rpc/client/studio-queries.ts';
import { studioClientEntry } from '#src/shared/ui/client-entry.ts';
import { PageFrame } from '#src/shared/ui/page-frame/page-frame.tsx';
import { PageTopbar } from '#src/shared/ui/page-topbar/page-topbar.tsx';

/**
 * Props of {@link GroupsPage}: the query results the server loaded for it and where its page starts.
 */
interface GroupsProps {
  readonly hydration: readonly Hydration.DehydratedAtom[];
  readonly start: ListingStart;
}

/**
 * The query of the groups page the props name.
 */
const pageQuery = (props: GroupsProps) => {
  return groupsQuery.atom(props.start);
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
          return <GroupsContent page={page} start={handle.props.start} />;
        }}
        empty={{
          placeholder: (
            <ListingEmptyState
              action={
                <ButtonLink href={libraryPageHref(undefined)} variant="secondary">
                  Open library
                </ButtonLink>
              }
              copy={EMPTY_GROUPS_COPY}
              icon={<GroupsIcon />}
            />
          ),
          when: isEmptyListing,
        }}
        heading={<PageTopbar facts={Option.getOrNull(Option.map(AsyncResult.value(result), groupsCount))} title="Groups" />}
        result={result}
        skeleton={<ListingSkeleton kind="folders" />}
      />
    );
  };
};

/**
 * The groups page, hydrated in the browser from the Studio client bundle.
 */
export const Groups = clientEntry(studioClientEntry('Groups'), GroupsPage);
