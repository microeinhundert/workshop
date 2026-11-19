import { Function, Option, Struct } from 'effect';
import { AsyncResult, type Hydration } from 'effect/reactivity';
import { clientEntry, type Handle } from 'remix/component';

import type { GalleryPageSchema } from '@/features/generations/model/gallery-views';
import { CollectionToolbar } from '@/features/generations/ui/collection-toolbar';
import { DeletionFlow } from '@/features/generations/ui/deletion-flow';
import { GalleryEmptyState } from '@/features/generations/ui/gallery-empty-state';
import { GalleryHeader } from '@/features/generations/ui/gallery-header';
import { GalleryPagination } from '@/features/generations/ui/gallery-pagination';
import { GalleryTopline } from '@/features/generations/ui/gallery-topline';
import { GenerationGrid } from '@/features/generations/ui/generation-grid';
import { presentText } from '@/shared/lib/text';
import { type GalleryPosition, galleryQuery } from '@/shared/rpc/studio-client';
import { studioClientEntry } from '@/shared/ui/client-entry';
import { useQuery } from '@/shared/ui/component-atoms';
import { Page } from '@/shared/ui/page';
import { PageFooter } from '@/shared/ui/page-footer';
import { Workspace } from '@/shared/ui/workspace';

/**
 * One page of the gallery.
 */
type GenerationsPage = typeof GalleryPageSchema.Type;

/**
 * Props of {@link GalleryPage}: the position its page starts at and the query results the server loaded for it.
 */
interface GalleryProps {
  readonly hydration: readonly Hydration.DehydratedAtom[];
  readonly position: GalleryPosition;
}

/**
 * A gallery without any generations.
 */
const EMPTY_PAGE: GenerationsPage = { generations: [], next_cursor: null };

/**
 * The query of the gallery page the props name.
 */
const pageQuery = (props: GalleryProps) => {
  return galleryQuery.atom(props.position);
};

/**
 * The library page listing saved generations newest first, with paging and delete confirmation; deleting a card
 * refreshes the page in place.
 */
const GalleryPage = (handle: Handle<GalleryProps>) => {
  const generations = useQuery(handle, pageQuery, Struct.get('hydration'));

  return () => {
    const result = generations();

    const page = Option.getOrElse(AsyncResult.value(result), Function.constant(EMPTY_PAGE));

    return (
      <Workspace>
        <DeletionFlow page="gallery">
          <Page width="library">
            <GalleryTopline />
            <GalleryHeader />
            <CollectionToolbar failure={AsyncResult.error(result)} page={page} />
            <GenerationGrid cards={page.generations} />
            {page.generations.length === 0 && <GalleryEmptyState />}
            <GalleryPagination next={presentText(page.next_cursor)} position={handle.props.position} />
            <PageFooter />
          </Page>
        </DeletionFlow>
      </Workspace>
    );
  };
};

/**
 * The gallery page, hydrated in the browser from the Studio client bundle.
 */
export const Gallery = clientEntry(studioClientEntry('Gallery'), GalleryPage);
