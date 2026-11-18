import { Option } from 'effect';
import { clientEntry, on, type Handle } from 'remix/component';

import { isPresentText, presentText, textOr } from '@/features/generations/model/text';
import { DeleteDialog, type DeletionTarget } from '@/features/generations/ui/delete-dialog';
import { GALLERY_PREVIEW_SIZES, previewSourceSet } from '@/shared/lib/preview-images';
import type { GalleryPage, GenerationCard } from '@/shared/model/view-models';
import { PageFooter } from '@/shared/ui/page-layout';
import { pluginUrl, studioRoutes } from '@/shared/ui/routes';

interface GenerationCardProps {
  item: GenerationCard;
  onDelete: (item: GenerationCard) => void;
}

interface GalleryProps {
  message?: string;
  page: GalleryPage;
  requestCursor?: string;
}

const PROMPT_PREVIEW_LENGTH = 180;
const PENDING_CARD_STATUSES = new Set(['Pending', 'Reasoning', 'Generating', 'Submitting']);
const CREATED_DATE_FORMAT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', timeZone: 'UTC', year: 'numeric' };

const createdDate = (created: string | null | undefined) => {
  if (!isPresentText(created)) {
    return '';
  }
  return new Date(created).toLocaleDateString('en-GB', CREATED_DATE_FORMAT);
};

const cardState = (status: string) => {
  if (status === 'Ready') {
    return 'ready';
  }
  if (PENDING_CARD_STATUSES.has(status)) {
    return 'pending';
  }
  return 'error';
};

const cardImage = (item: GenerationCard, unavailable: boolean, onError: () => void) => {
  if (unavailable) {
    return <span class="preview-fallback">Preview unavailable</span>;
  }
  if (!isPresentText(item.image_url)) {
    return <span class="preview-fallback">{item.status}</span>;
  }
  return <img alt="Generated person composition" loading="lazy" decoding="async" sizes={GALLERY_PREVIEW_SIZES} srcset={previewSourceSet(item.image_url, 'gallery')} src={item.image_url} mix={on('error', onError)} />;
};

const deleteLabel = (isGroup: boolean, date: string) => {
  const subject = isGroup ? 'group' : 'generation';
  if (date === '') {
    return `Delete ${subject}`;
  }
  return `Delete ${subject} from ${date}`;
};

const promptPreview = (prompt: string | null | undefined) => {
  if (!isPresentText(prompt)) {
    return 'No caption saved';
  }
  return prompt.slice(0, PROMPT_PREVIEW_LENGTH);
};

const newestFirst = (generations: readonly GenerationCard[]) => {
  return generations.toSorted((first, second) => {
    return textOr(second.created, '').localeCompare(textOr(first.created, ''));
  });
};

const nextPageUrl = (nextCursor: string | null) => {
  return Option.map(presentText(nextCursor), (cursor) => {
    return `${studioRoutes.generations.href()}?cursor=${encodeURIComponent(cursor)}`;
  });
};

const collectionNotice = (count: number, hasMore: boolean) => {
  const plural = count === 1 ? '' : 's';
  const more = hasMore ? ' · more available' : '';
  return `${count} generation${plural} shown${more}`;
};

export const GenerationCardView = (handle: Handle<GenerationCardProps>) => {
  let unavailable = false;
  const markUnavailable = () => {
    unavailable = true;
    void handle.update();
  };
  return () => {
    const { item } = handle.props;
    const isGroup = item.kind === 'bulk';
    const date = createdDate(item.created);
    const preview = (
      <>
        {cardImage(item, unavailable, markUnavailable)}
        {isGroup && <span class="group-count">{item.count} images</span>}
      </>
    );
    return (
      <article>
        <>
          {isPresentText(item.view_url) ? (
            <a class="preview" href={item.view_url} aria-label="View composition">
              {preview}
            </a>
          ) : (
            <div class="preview">{preview}</div>
          )}
        </>
        <div class="body">
          <div class="card-heading">
            <h2>{isGroup ? 'Generation group' : 'Person composition'}</h2>
            <span class="state-pill" data-state={cardState(item.status)}>
              {item.status}
            </span>
          </div>
          <time dateTime={Option.getOrUndefined(presentText(item.created))}>{date}</time>
          {isGroup && (
            <p class="group-progress">
              {item.counts.ready} of {item.count} ready
            </p>
          )}
          <p class="prompt">{promptPreview(item.prompt)}</p>
          <div class="actions">
            {isPresentText(item.view_url) && (
              <a class="view" href={item.view_url}>
                {isGroup ? 'View group' : 'View composition'}
              </a>
            )}
            <button
              type="button"
              class="delete"
              aria-label={deleteLabel(isGroup, date)}
              title="Delete generation"
              mix={on('click', () => {
                handle.props.onDelete(item);
              })}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7" />
              </svg>
            </button>
          </div>
        </div>
      </article>
    );
  };
};

const GalleryView = (handle: Handle<GalleryProps>) => {
  let selected: DeletionTarget | null = null;
  let previous = handle.props.page;
  const select = (item: GenerationCard) => {
    selected = item;
    void handle.update();
  };
  const closeDialog = () => {
    selected = null;
    void handle.update();
  };
  return () => {
    const { message, page } = handle.props;
    if (previous !== page) {
      previous = page;
      selected = null;
    }
    const items = newestFirst(page.generations);
    const more = nextPageUrl(page.next_cursor);
    return (
      <main id="main" class="workspace">
        <div class="page">
          <div class="page-topline">
            <span>Studio / Library</span>
            <span class="private-label">
              <span class="privacy-dot" aria-hidden="true" />
              Only visible to you
            </span>
          </div>
          <header class="page-heading">
            <div>
              <p class="eyebrow">THE COLLECTION</p>
              <h1>
                Your generations<span class="heading-dot">.</span>
              </h1>
              <p class="intro">Compositions, versions, and the ideas behind them.</p>
            </div>
            <a class="button button-primary" href={pluginUrl} target="_blank" rel="noopener">
              Open in ChatGPT <span aria-hidden="true">↗</span>
            </a>
          </header>
          <div class="collection-toolbar">
            <span class="section-label">ALL GENERATIONS</span>
            <p id="notice" role="status" aria-live="polite">
              {textOr(message, collectionNotice(items.length, Option.isSome(more)))}
            </p>
          </div>
          <div id="grid" aria-label="Saved generations" aria-busy="false">
            {items.map((item) => {
              return <GenerationCardView key={`${item.draft_id}/${item.request_id}`} item={item} onDelete={select} />;
            })}
          </div>
          {items.length === 0 && (
            <section id="empty-state" class="empty-state">
              <span class="empty-symbol" aria-hidden="true">
                ✳
              </span>
              <h2>Your collection starts here.</h2>
              <p>Your saved compositions will appear here. Start with a scene and a person in your ChatGPT conversation.</p>
              <span class="empty-note">Create in chat. Collect here.</span>
            </section>
          )}
          <div class="pagination">
            {isPresentText(handle.props.requestCursor) && (
              <a class="button button-secondary" href={studioRoutes.generations.href()}>
                Back to newest
              </a>
            )}
            {Option.isSome(more) && (
              <a id="more" class="button button-secondary" href={more.value}>
                Next generations <span aria-hidden="true">→</span>
              </a>
            )}
          </div>
          <PageFooter />
        </div>
        <DeleteDialog selected={selected} onClose={closeDialog} returnTo={studioRoutes.generations.href()} />
      </main>
    );
  };
};

export const Gallery = clientEntry('/assets/studio.js#Gallery', GalleryView);
