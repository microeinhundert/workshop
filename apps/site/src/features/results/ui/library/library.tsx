import { LibraryIcon } from '@studio/icons/library.tsx';
import { StarIcon } from '@studio/icons/star.tsx';
import { ButtonLink } from '@studio/ui/components/button/button.tsx';
import { useQuery } from '@studio/ui/lib/component-atoms.ts';
import { Match, Option, Struct } from 'effect';
import { AsyncResult, type Hydration } from 'effect/reactivity';
import { clientEntry, type Handle } from 'remix/component';

import { emptyLibraryCopy, libraryLabel } from '#src/features/generations/model/library-display.ts';
import { type LibraryFilter, type LibraryQuery, libraryStart } from '#src/features/generations/model/library-query.ts';
import { isEmptyListing } from '#src/features/generations/model/listing-display.ts';
import { DeletionFlow } from '#src/features/generations/ui/deletion-flow.tsx';
import { ListingEmptyState } from '#src/features/generations/ui/listing-empty-state/listing-empty-state.remix.tsx';
import { libraryPageHref } from '#src/features/generations/ui/listing-pages.ts';
import { ListingSkeleton } from '#src/features/generations/ui/listing-skeleton/listing-skeleton.tsx';
import { pageCount } from '#src/features/results/model/library-images.ts';
import { LibraryContent } from '#src/features/results/ui/library-content/library-content.tsx';
import { LibraryFilterSwitch } from '#src/features/results/ui/library-filter-switch/library-filter-switch.remix.tsx';
import { favoritesQuery, imagesQuery } from '#src/shared/rpc/client/studio-queries.ts';
import { studioClientEntry } from '#src/shared/ui/client-entry.ts';
import { PageFrame } from '#src/shared/ui/page-frame/page-frame.tsx';
import { PageTopbar } from '#src/shared/ui/page-topbar/page-topbar.tsx';

/**
 * Props of {@link LibraryPage}: the query results the server loaded for it and the library query its URL names, the
 * position its page starts at and the filter of the images it shows, if any.
 */
interface LibraryProps {
  readonly hydration: readonly Hydration.DehydratedAtom[];
  readonly query: LibraryQuery;
}

/**
 * The query of the library page the props name: the favorites page under the favorites filter, otherwise the page of
 * all images.
 */
const pageQuery = ({ query }: LibraryProps) => {
  return Match.value(query.filter).pipe(
    Match.when('favorites', () => {
      return favoritesQuery.atom(libraryStart(query));
    }),
    Match.orElse(() => {
      return imagesQuery.atom(libraryStart(query));
    }),
  );
};

/**
 * The placeholder of the library while it lists no images: the favorites point back to every image, the whole
 * library to the chat that composes them.
 */
const emptyLibrary = (filter: LibraryFilter) => {
  return Match.value(filter).pipe(
    Match.when('favorites', () => {
      return (
        <ListingEmptyState
          action={
            <ButtonLink href={libraryPageHref(undefined)} variant="secondary">
              Show all images
            </ButtonLink>
          }
          copy={emptyLibraryCopy(filter)}
          icon={<StarIcon />}
        />
      );
    }),
    Match.orElse(() => {
      return <ListingEmptyState copy={emptyLibraryCopy(filter)} icon={<LibraryIcon />} />;
    }),
  );
};

/**
 * The library page: every image, newest first, in an edge-to-edge grid sectioned by day, or only the favorites; its
 * head carries the count and the switch between the two. Pressing an image opens the viewer; deleting an image or
 * changing a favorite there refreshes the page in place.
 */
const LibraryPage = (handle: Handle<LibraryProps>) => {
  const images = useQuery(handle, pageQuery, Struct.get('hydration'));

  return () => {
    const { filter } = handle.props.query;
    const result = images();

    return (
      <DeletionFlow page="library">
        <PageFrame
          content={(page) => {
            return <LibraryContent page={page} query={handle.props.query} />;
          }}
          empty={{
            placeholder: emptyLibrary(filter),
            when: isEmptyListing,
          }}
          heading={
            <PageTopbar facts={Option.getOrNull(Option.map(AsyncResult.value(result), pageCount))} title={libraryLabel(filter)}>
              <LibraryFilterSwitch filter={filter} />
            </PageTopbar>
          }
          result={result}
          skeleton={<ListingSkeleton kind="images" />}
        />
      </DeletionFlow>
    );
  };
};

/**
 * The library page, hydrated in the browser from the Studio client bundle.
 */
export const Library = clientEntry(studioClientEntry('Library'), LibraryPage);
