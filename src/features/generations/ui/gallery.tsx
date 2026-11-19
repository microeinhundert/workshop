import { Option } from 'effect';
import { AsyncResult, type Hydration } from 'effect/reactivity';
import { clientEntry, type Handle } from 'remix/component';

import type { GalleryPageSchema } from '@/features/generations/model/gallery-views';
import { CollectionToolbar } from '@/features/generations/ui/collection-toolbar';
import { DeleteDialog } from '@/features/generations/ui/delete-dialog';
import { GalleryEmptyState } from '@/features/generations/ui/gallery-empty-state';
import { GalleryHeader } from '@/features/generations/ui/gallery-header';
import { GalleryPagination } from '@/features/generations/ui/gallery-pagination';
import { GalleryTopline } from '@/features/generations/ui/gallery-topline';
import { GenerationGrid } from '@/features/generations/ui/generation-grid';
import { useDeletionSelection } from '@/features/generations/ui/use-deletion-selection';
import { presentText } from '@/shared/lib/text';
import { generationsQuery } from '@/shared/rpc/studio-client';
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
 * Props of the gallery page: the cursor its page starts at (empty for the newest page) and the query results the
 * server loaded for it.
 */
interface GalleryProps {
  readonly cursor: string;
  readonly hydration: readonly Hydration.DehydratedAtom[];
}

/**
 * A gallery without any generations.
 */
const EMPTY_PAGE: GenerationsPage = { generations: [], next_cursor: null };

/**
 * The query of the gallery page the props name.
 */
const pageQuery = (props: GalleryProps) => {
  return generationsQuery(props.cursor);
};

/**
 * The query results the server loaded for the page.
 */
const seededResults = (props: GalleryProps) => {
  return props.hydration;
};

/**
 * The library page listing saved generations newest first, with paging and delete confirmation; deleting a card
 * refreshes the page in place.
 */
const GalleryPage = (handle: Handle<GalleryProps>) => {
  const generations = useQuery(handle, pageQuery, seededResults);
  const selection = useDeletionSelection(handle);

  /**
   * Closes the dialog once a card is deleted; the deletion already refreshed the page.
   */
  const closeAfterDeletion = () => {
    return selection.close;
  };

  return () => {
    const result = generations();

    const page = Option.getOrElse(AsyncResult.value(result), () => {
      return EMPTY_PAGE;
    });

    return (
      <Workspace>
        <Page width="library">
          <GalleryTopline />
          <GalleryHeader />
          <CollectionToolbar failure={AsyncResult.error(result)} page={page} />
          <GenerationGrid cards={page.generations} onDelete={selection.open} />
          {page.generations.length === 0 && <GalleryEmptyState />}
          <GalleryPagination cursor={handle.props.cursor} next={presentText(page.next_cursor)} />
          <PageFooter />
        </Page>
        <DeleteDialog onClose={selection.close} onDeleted={closeAfterDeletion} selected={selection.read()} />
      </Workspace>
    );
  };
};

/**
 * The gallery page, hydrated in the browser from the Studio client bundle.
 */
export const Gallery = clientEntry(studioClientEntry('Gallery'), GalleryPage);
