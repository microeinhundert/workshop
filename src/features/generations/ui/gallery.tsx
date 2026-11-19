import { Array, Option } from 'effect';
import { AsyncResult, type Hydration } from 'effect/reactivity';
import { clientEntry, type Handle } from 'remix/component';

import type { DeletionTarget } from '@/features/generations/model/deletion-target';
import { collectionNotice, newestFirst } from '@/features/generations/model/gallery-display';
import type { GalleryPageSchema } from '@/features/generations/model/gallery-views';
import { DeleteDialog, useDeletionSelection } from '@/features/generations/ui/delete-dialog';
import { GenerationCardView } from '@/features/generations/ui/generation-card';
import { presentText } from '@/shared/lib/text';
import { type CallFailure, callFailureMessage, generationsQuery } from '@/shared/rpc/studio-client';
import { useQuery } from '@/shared/ui/component-atoms';
import { PageFooter } from '@/shared/ui/page-layout';
import { PLUGIN_URL, studioClientEntry, studioRoutes } from '@/shared/ui/routes';

/**
 * One page of the gallery.
 */
type GalleryPage = typeof GalleryPageSchema.Type;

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
const EMPTY_PAGE: GalleryPage = { generations: [], next_cursor: null };

/**
 * Link to the gallery page that starts at a cursor.
 */
const pageHref = (cursor: string) => {
  return studioRoutes.pages.generations.href(null, { searchParams: { cursor } });
};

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
 * The breadcrumb line with the privacy note.
 */
const galleryTopline = () => {
  return (
    <div class="page-topline">
      <span>Studio / Library</span>
      <span class="private-label">
        <span aria-hidden="true" class="privacy-dot" />
        Only visible to you
      </span>
    </div>
  );
};

/**
 * The page heading with the link back to ChatGPT, where new generations are created.
 */
const galleryHeader = () => {
  return (
    <header class="page-heading">
      <div>
        <p class="eyebrow">THE COLLECTION</p>
        <h1>
          Your generations<span class="heading-dot">.</span>
        </h1>
        <p class="intro">Compositions, versions, and the ideas behind them.</p>
      </div>
      <a class="button button-primary" href={PLUGIN_URL} rel="noopener" target="_blank">
        Open in ChatGPT <span aria-hidden="true">↗</span>
      </a>
    </header>
  );
};

/**
 * The placeholder shown while the collection is empty.
 */
const emptyState = () => {
  return (
    <section class="empty-state" id="empty-state">
      <span aria-hidden="true" class="empty-symbol">
        ✳
      </span>
      <h2>Your collection starts here.</h2>
      <p>Your saved compositions will appear here. Start with a scene and a person in your ChatGPT conversation.</p>
      <span class="empty-note">Create in chat. Collect here.</span>
    </section>
  );
};

/**
 * Links back to the newest page and on to the next page, each shown only when it applies.
 */
const pagination = (cursor: string, next: Option.Option<string>) => {
  return (
    <div class="pagination">
      {cursor !== '' && (
        <a class="button button-secondary" data-rmx-prefetch="intent" href={studioRoutes.pages.generations.href()}>
          Back to newest
        </a>
      )}
      {Option.isSome(next) && (
        <a class="button button-secondary" data-rmx-prefetch="intent" href={pageHref(next.value)} id="more">
          Next generations <span aria-hidden="true">→</span>
        </a>
      )}
    </div>
  );
};

/**
 * The toolbar above the grid: why the gallery could not be updated, or how many generations it lists.
 */
const collectionToolbar = (result: AsyncResult.AsyncResult<GalleryPage, CallFailure>, page: GalleryPage) => {
  const notice = Option.match(AsyncResult.error(result), {
    onNone: () => {
      return collectionNotice(page.generations.length, presentText(page.next_cursor));
    },
    onSome: callFailureMessage,
  });

  return (
    <div class="collection-toolbar">
      <span class="section-label">ALL GENERATIONS</span>
      <p aria-live="polite" id="notice" role="status">
        {notice}
      </p>
    </div>
  );
};

/**
 * The grid of generation cards, newest first.
 */
const generationGrid = (page: GalleryPage, onDelete: (item: DeletionTarget) => void) => {
  return (
    <div aria-busy="false" aria-label="Saved generations" id="grid">
      {Array.map(newestFirst(page.generations), (item) => {
        return <GenerationCardView item={item} key={`${item.draft_id}/${item.request_id}`} onDelete={onDelete} />;
      })}
    </div>
  );
};

/**
 * The library page listing saved generations newest first, with paging and delete confirmation; deleting a card
 * refreshes the page in place.
 */
const GalleryView = (handle: Handle<GalleryProps>) => {
  const generations = useQuery(handle, pageQuery, seededResults);

  const selection = useDeletionSelection(handle);

  return () => {
    const result = generations();

    const page = Option.getOrElse(AsyncResult.value(result), () => {
      return EMPTY_PAGE;
    });

    return (
      <main class="workspace" id="main">
        <div class="page">
          {galleryTopline()}
          {galleryHeader()}
          {collectionToolbar(result, page)}
          {generationGrid(page, selection.open)}
          {page.generations.length === 0 && emptyState()}
          {pagination(handle.props.cursor, presentText(page.next_cursor))}
          <PageFooter />
        </div>
        <DeleteDialog onClose={selection.close} onDeleted={selection.clear} selected={selection.read()} />
      </main>
    );
  };
};

/**
 * The gallery page, hydrated in the browser from the Studio client bundle.
 */
export const Gallery = clientEntry(studioClientEntry('Gallery'), GalleryView);
