import { useQuery } from '@studio/ui/lib/component-atoms.ts';
import { Match, Option, Struct } from 'effect';
import { AsyncResult, type Hydration } from 'effect/reactivity';
import { clientEntry, type Handle } from 'remix/component';

import { collectionLabel, emptyCollectionCopy, isEmptyCollection } from '#src/features/generations/model/gallery-display.ts';
import { galleryPosition, type GalleryQuery } from '#src/features/generations/model/gallery-views.ts';
import { DeletionFlow } from '#src/features/generations/ui/deletion-flow.tsx';
import { GalleryEmptyState } from '#src/features/generations/ui/gallery-empty-state/gallery-empty-state.tsx';
import { pageCount } from '#src/features/results/model/gallery-images.ts';
import { LibraryContent } from '#src/features/results/ui/library-content/library-content.tsx';
import { LibraryFilter } from '#src/features/results/ui/library-filter/library-filter.tsx';
import { favoritesQuery, imagesQuery } from '#src/shared/rpc/studio-queries.ts';
import { studioClientEntry } from '#src/shared/ui/client-entry.ts';
import { PageFrame } from '#src/shared/ui/page-frame/page-frame.tsx';
import { PageTopbar } from '#src/shared/ui/page-topbar/page-topbar.tsx';

/**
 * Props of {@link LibraryPage}: the query results the server loaded for it and the gallery query its URL names, the
 * position its page starts at and the filter of the images it shows, if any.
 */
interface LibraryProps {
  readonly hydration: readonly Hydration.DehydratedAtom[];
  readonly query: GalleryQuery;
}

/**
 * The query of the library page the props name: the favorites page under the favorites filter, otherwise the page of
 * all images.
 */
const pageQuery = ({ query }: LibraryProps) => {
  return Match.value(query.filter).pipe(
    Match.when('favorites', () => {
      return favoritesQuery.atom(galleryPosition(query));
    }),
    Match.orElse(() => {
      return imagesQuery.atom(galleryPosition(query));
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
      <DeletionFlow page="gallery">
        <PageFrame
          content={(page) => {
            return <LibraryContent page={page} query={handle.props.query} />;
          }}
          empty={{
            placeholder: <GalleryEmptyState copy={emptyCollectionCopy(filter)} />,
            when: isEmptyCollection,
          }}
          heading={
            <PageTopbar facts={Option.getOrNull(Option.map(AsyncResult.value(result), pageCount))} title={collectionLabel(filter)}>
              <LibraryFilter filter={filter} />
            </PageTopbar>
          }
          result={result}
        />
      </DeletionFlow>
    );
  };
};

/**
 * The library page, hydrated in the browser from the Studio client bundle.
 */
export const Library = clientEntry(studioClientEntry('Library'), LibraryPage);
