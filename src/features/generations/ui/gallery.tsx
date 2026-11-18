import { Option } from 'effect';
import { clientEntry, type Handle, on } from 'remix/component';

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

const createdDate = (created: null | string | undefined) => {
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
  return <img alt="Generated person composition" decoding="async" loading="lazy" mix={on('error', onError)} sizes={GALLERY_PREVIEW_SIZES} src={item.image_url} srcset={previewSourceSet(item.image_url, 'gallery')} />;
};

const deleteLabel = (isGroup: boolean, date: string) => {
  const subject = isGroup ? 'group' : 'generation';
  if (date === '') {
    return `Delete ${subject}`;
  }
  return `Delete ${subject} from ${date}`;
};

const promptPreview = (prompt: null | string | undefined) => {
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

const nextPageUrl = (nextCursor: null | string) => {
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
            <a aria-label="View composition" class="preview" href={item.view_url}>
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
      <main class="workspace" id="main">
        <div class="page">
          <div class="page-topline">
            <span>Studio / Library</span>
            <span class="private-label">
              <span aria-hidden="true" class="privacy-dot" />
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
            <a class="button button-primary" href={pluginUrl} rel="noopener" target="_blank">
              Open in ChatGPT <span aria-hidden="true">↗</span>
            </a>
          </header>
          <div class="collection-toolbar">
            <span class="section-label">ALL GENERATIONS</span>
            <p aria-live="polite" id="notice" role="status">
              {textOr(message, collectionNotice(items.length, Option.isSome(more)))}
            </p>
          </div>
          <div aria-busy="false" aria-label="Saved generations" id="grid">
            {items.map((item) => {
              return <GenerationCardView item={item} key={`${item.draft_id}/${item.request_id}`} onDelete={select} />;
            })}
          </div>
          {items.length === 0 && (
            <section class="empty-state" id="empty-state">
              <span aria-hidden="true" class="empty-symbol">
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
              <a class="button button-secondary" href={more.value} id="more">
                Next generations <span aria-hidden="true">→</span>
              </a>
            )}
          </div>
          <PageFooter />
        </div>
        <DeleteDialog onClose={closeDialog} returnTo={studioRoutes.generations.href()} selected={selected} />
      </main>
    );
  };
};

export const Gallery = clientEntry('/assets/studio.js#Gallery', GalleryView);
