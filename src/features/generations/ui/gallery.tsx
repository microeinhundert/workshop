import { Array, DateTime, HashSet, MutableRef, Option, Order, String } from 'effect';
import { clientEntry, type Handle, on } from 'remix/component';

import type { GalleryPageSchema, GenerationCardSchema } from '@/features/generations/model/gallery-views';
import { DeleteDialog, type DeletionTarget } from '@/features/generations/ui/delete-dialog';
import { GALLERY_PREVIEW_SIZES, previewSourceSet } from '@/shared/lib/preview-images';
import { isPresentText, presentText, textOr } from '@/shared/lib/text';
import { PageFooter } from '@/shared/ui/page-layout';
import { PLUGIN_URL, studioClientEntry, studioRoutes } from '@/shared/ui/routes';
import { mergeState } from '@/shared/ui/state';

/**
 * One page of the gallery as the page receives it.
 */
type GalleryPage = typeof GalleryPageSchema.Encoded;

/**
 * A gallery card as the page receives it.
 */
type GenerationCard = typeof GenerationCardSchema.Encoded;

/**
 * Props of one gallery card: the generation or group it shows and the delete request handler.
 */
interface GenerationCardProps {
  readonly item: GenerationCard;
  readonly onDelete: (item: GenerationCard) => void;
}

/**
 * Props of the gallery page: one page of cards, an optional notice and the cursor it was requested with.
 */
interface GalleryProps {
  readonly message?: string;
  readonly page: GalleryPage;
  readonly requestCursor?: string;
}

/**
 * Gallery state: the card awaiting delete confirmation and the page it was selected on.
 */
interface GalleryState {
  readonly previous: GalleryPage;
  readonly selected: DeletionTarget | null;
}

/**
 * Longest prompt excerpt shown on a card, keeping cards a uniform height.
 */
const PROMPT_PREVIEW_LENGTH = 180;

/**
 * Card statuses shown as still in progress rather than failed.
 */
const PENDING_CARD_STATUSES = HashSet.make('Pending', 'Reasoning', 'Generating', 'Submitting');

/**
 * Date format for card timestamps; formatted in UTC so server and browser render the same text.
 */
const CREATED_DATE_FORMAT = { day: 'numeric', locale: 'en-GB', month: 'short', year: 'numeric' } satisfies Intl.DateTimeFormatOptions & { readonly locale: string };

/**
 * Cards ordered by creation time, newest first; cards without a date sort last.
 */
const NEWEST_FIRST = Order.flip(
  Order.mapInput(String.Order, (card: GenerationCard) => {
    return textOr(card.created, '');
  }),
);

/**
 * The creation date shown on a card, or an empty string for records without a valid one.
 */
const createdDate = (created: null | string | undefined) => {
  return presentText(created).pipe(
    Option.flatMap(DateTime.make),
    Option.map(DateTime.formatUtc(CREATED_DATE_FORMAT)),
    Option.getOrElse(() => {
      return '';
    }),
  );
};

/**
 * The visual state of a card's status pill: ready, still pending, or an error.
 */
const cardState = (status: string) => {
  if (status === 'Ready') {
    return 'ready';
  }

  if (HashSet.has(PENDING_CARD_STATUSES, status)) {
    return 'pending';
  }

  return 'error';
};

/**
 * The card's preview image, or a text fallback when there is no image or it failed to load.
 */
const cardImage = (item: GenerationCard, unavailable: boolean, onError: () => void) => {
  if (unavailable) {
    return <span class="preview-fallback">Preview unavailable</span>;
  }

  if (!isPresentText(item.image_url)) {
    return <span class="preview-fallback">{item.status}</span>;
  }

  return <img alt="Generated person composition" decoding="async" loading="lazy" mix={on('error', onError)} sizes={GALLERY_PREVIEW_SIZES} src={item.image_url} srcset={previewSourceSet(item.image_url, 'gallery')} />;
};

/**
 * Accessible label of the delete button, naming the date so screen reader users can tell cards apart.
 */
const deleteLabel = (isGroup: boolean, date: string) => {
  const subject = isGroup ? 'group' : 'generation';

  if (date === '') {
    return `Delete ${subject}`;
  }

  return `Delete ${subject} from ${date}`;
};

/**
 * The prompt excerpt shown on a card, or a placeholder when no caption was saved.
 */
const promptPreview = (prompt: null | string | undefined) => {
  if (!isPresentText(prompt)) {
    return 'No caption saved';
  }

  return String.takeLeft(prompt, PROMPT_PREVIEW_LENGTH);
};

/**
 * Orders cards by creation time, newest first; cards without a date sort last.
 */
const newestFirst = (generations: readonly GenerationCard[]) => {
  return Array.sort(generations, NEWEST_FIRST);
};

/**
 * Link to the next gallery page, present only when more generations exist.
 */
const nextPageUrl = (nextCursor: null | string) => {
  return Option.map(presentText(nextCursor), (cursor) => {
    return `${studioRoutes.pages.generations.href()}?cursor=${encodeURIComponent(cursor)}`;
  });
};

/**
 * Status line summarising how many generations are shown and whether more exist.
 */
const collectionNotice = (count: number, hasMore: boolean) => {
  const plural = count === 1 ? '' : 's';
  const more = hasMore ? ' · more available' : '';

  return `${count} generation${plural} shown${more}`;
};

/**
 * Wraps the card preview in a link to the composition when the card has a view page.
 */
const cardPreview = (item: GenerationCard, preview: JSX.Element) => {
  if (!isPresentText(item.view_url)) {
    return <div class="preview">{preview}</div>;
  }

  return (
    <a aria-label="View composition" class="preview" href={item.view_url}>
      {preview}
    </a>
  );
};

/**
 * How many images of a group are ready; single generations show nothing.
 */
const groupProgress = (item: GenerationCard) => {
  if (item.kind !== 'bulk') {
    return false;
  }

  return (
    <p class="group-progress">
      {item.counts.ready} of {item.count} ready
    </p>
  );
};

/**
 * The card's view link and delete button.
 */
const cardActions = (handle: Handle<GenerationCardProps>, date: string) => {
  const { item } = handle.props;
  const isGroup = item.kind === 'bulk';

  return (
    <div class="actions">
      {isPresentText(item.view_url) && (
        <a class="view" href={item.view_url}>
          {isGroup ? 'View group' : 'View composition'}
        </a>
      )}
      <button
        aria-label={deleteLabel(isGroup, date)}
        class="delete"
        mix={on('click', () => {
          handle.props.onDelete(item);
        })}
        title="Delete generation"
        type="button"
      >
        <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
          <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7" />
        </svg>
      </button>
    </div>
  );
};

/**
 * The card's text: title, status, date, group progress, prompt excerpt and actions.
 */
const cardBody = (handle: Handle<GenerationCardProps>, date: string) => {
  const { item } = handle.props;

  return (
    <div class="body">
      <div class="card-heading">
        <h2>{item.kind === 'bulk' ? 'Generation group' : 'Person composition'}</h2>
        <span class="state-pill" data-state={cardState(item.status)}>
          {item.status}
        </span>
      </div>
      <time dateTime={Option.getOrUndefined(presentText(item.created))}>{date}</time>
      {groupProgress(item)}
      <p class="prompt">{promptPreview(item.prompt)}</p>
      {cardActions(handle, date)}
    </div>
  );
};

/**
 * One gallery card for a generation or group, falling back to text when its preview fails to load.
 */
export const GenerationCardView = (handle: Handle<GenerationCardProps>) => {
  let unavailable = false;

  /**
   * Switches the card to its text fallback after the preview image failed to load.
   */
  const markUnavailable = () => {
    unavailable = true;
    void handle.update();
  };

  return () => {
    const { item } = handle.props;
    const date = createdDate(item.created);

    const preview = (
      <>
        {cardImage(item, unavailable, markUnavailable)}
        {item.kind === 'bulk' && <span class="group-count">{item.count} images</span>}
      </>
    );

    return (
      <article>
        <>{cardPreview(item, preview)}</>
        {cardBody(handle, date)}
      </article>
    );
  };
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
const pagination = (requestCursor: string | undefined, more: Option.Option<string>) => {
  return (
    <div class="pagination">
      {isPresentText(requestCursor) && (
        <a class="button button-secondary" href={studioRoutes.pages.generations.href()}>
          Back to newest
        </a>
      )}
      {Option.isSome(more) && (
        <a class="button button-secondary" href={more.value} id="more">
          Next generations <span aria-hidden="true">→</span>
        </a>
      )}
    </div>
  );
};

/**
 * The toolbar above the grid, showing the page notice or how many generations are listed.
 */
const collectionToolbar = (message: string | undefined, count: number, hasMore: boolean) => {
  return (
    <div class="collection-toolbar">
      <span class="section-label">ALL GENERATIONS</span>
      <p aria-live="polite" id="notice" role="status">
        {textOr(message, collectionNotice(count, hasMore))}
      </p>
    </div>
  );
};

/**
 * The grid of generation cards.
 */
const generationGrid = (items: readonly GenerationCard[], onDelete: (item: GenerationCard) => void) => {
  return (
    <div aria-busy="false" aria-label="Saved generations" id="grid">
      {Array.map(items, (item) => {
        return <GenerationCardView item={item} key={`${item.draft_id}/${item.request_id}`} onDelete={onDelete} />;
      })}
    </div>
  );
};

/**
 * The page content: header, notice, the newest-first card grid and paging.
 */
const galleryPage = ({ message, page, requestCursor }: GalleryProps, onDelete: (item: GenerationCard) => void) => {
  const items = newestFirst(page.generations);
  const more = nextPageUrl(page.next_cursor);

  return (
    <div class="page">
      {galleryTopline()}
      {galleryHeader()}
      {collectionToolbar(message, items.length, Option.isSome(more))}
      {generationGrid(items, onDelete)}
      {items.length === 0 && emptyState()}
      {pagination(requestCursor, more)}
      <PageFooter />
    </div>
  );
};

/**
 * The library page listing saved generations newest first, with paging and delete confirmation.
 */
const GalleryView = (handle: Handle<GalleryProps>) => {
  const state = MutableRef.make<GalleryState>({ previous: handle.props.page, selected: null });

  /**
   * Opens the delete confirmation for a card.
   */
  const select = (item: GenerationCard) => {
    mergeState(state, { selected: item });
    void handle.update();
  };

  /**
   * Clears the selection after the delete dialog closed.
   */
  const closeDialog = () => {
    mergeState(state, { selected: null });
    void handle.update();
  };

  return () => {
    const { page } = handle.props;

    if (MutableRef.get(state).previous !== page) {
      mergeState(state, { previous: page, selected: null });
    }

    return (
      <main class="workspace" id="main">
        {galleryPage(handle.props, select)}
        <DeleteDialog onClose={closeDialog} returnTo={studioRoutes.pages.generations.href()} selected={MutableRef.get(state).selected} />
      </main>
    );
  };
};

/**
 * The gallery page, hydrated in the browser from the Studio client bundle.
 */
export const Gallery = clientEntry(studioClientEntry('Gallery'), GalleryView);
