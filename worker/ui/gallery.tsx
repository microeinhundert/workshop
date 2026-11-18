import { clientEntry, on } from 'remix/component';
import type { Handle } from 'remix/component';
import type { GalleryPage, GenerationCard } from '../shared/view-models.ts';
import { GALLERY_PREVIEW_SIZES, previewSourceSet } from '../shared/preview-images.ts';
import { DeleteDialog, type DeletionTarget } from './delete-dialog.tsx';
import { PageFooter } from './layout.tsx';
import { pluginUrl, studioRoutes } from './routes.ts';
export function GenerationCardView(
  handle: Handle<{ item: GenerationCard; onDelete: (item: GenerationCard) => void }>,
) {
  let unavailable = false;
  return () => {
    const item = handle.props.item,
      group = item.kind === 'bulk';
    const date = item.created
      ? new Date(item.created).toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          timeZone: 'UTC',
        })
      : '';
    const preview = (
      <>
        {item.image_url && !unavailable ? (
          <img
            alt="Generated person composition"
            loading="lazy"
            decoding="async"
            sizes={GALLERY_PREVIEW_SIZES}
            srcset={previewSourceSet(item.image_url, 'gallery')}
            src={item.image_url}
            mix={on('error', () => {
              unavailable = true;
              void handle.update();
            })}
          />
        ) : (
          <span class="preview-fallback">
            {unavailable ? 'Preview unavailable' : item.status}
          </span>
        )}
        {group && <span class="group-count">{item.count} images</span>}
      </>
    );
    return (
      <article>
        <>
          {item.view_url ? (
            <a class="preview" href={item.view_url} aria-label="View composition">
              {preview}
            </a>
          ) : (
            <div class="preview">{preview}</div>
          )}
        </>
        <div class="body">
          <div class="card-heading">
            <h2>{group ? 'Generation group' : 'Person composition'}</h2>
            <span
              class="state-pill"
              data-state={
                item.status === 'Ready'
                  ? 'ready'
                  : ['Pending', 'Reasoning', 'Generating', 'Submitting'].includes(
                        item.status,
                      )
                    ? 'pending'
                    : 'error'
              }
            >
              {item.status}
            </span>
          </div>
          <time dateTime={item.created || undefined}>{date}</time>
          {group && (
            <p class="group-progress">
              {item.counts.ready} of {item.count} ready
            </p>
          )}
          <p class="prompt">
            {item.prompt ? item.prompt.slice(0, 180) : 'No caption saved'}
          </p>
          <div class="actions">
            {item.view_url && (
              <a class="view" href={item.view_url}>
                {group ? 'View group' : 'View composition'}
              </a>
            )}
            <button
              type="button"
              class="delete"
              aria-label={`Delete ${group ? 'group' : 'generation'}${date ? ' from ' + date : ''}`}
              title="Delete generation"
              mix={on('click', () => handle.props.onDelete(item))}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                aria-hidden="true"
              >
                <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7" />
              </svg>
            </button>
          </div>
        </div>
      </article>
    );
  };
}
export const Gallery = clientEntry(
  '/assets/studio.js#Gallery',
  function Gallery(
    handle: Handle<{ page: GalleryPage; requestCursor?: string; message?: string }>,
  ) {
    let selected: DeletionTarget | null = null,
      previous = handle.props.page;
    const select = (item: GenerationCard) => {
      selected = item;
      void handle.update();
    };
    return () => {
      const { page, message } = handle.props;
      if (previous !== page) {
        previous = page;
        selected = null;
      }
      const items = [...page.generations].sort((a, b) =>
        (b.created || '').localeCompare(a.created || ''),
      );
      const more = page.next_cursor
        ? `${studioRoutes.generations.href()}?cursor=${encodeURIComponent(page.next_cursor)}`
        : undefined;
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
              <a
                class="button button-primary"
                href={pluginUrl}
                target="_blank"
                rel="noopener"
              >
                Open in ChatGPT <span aria-hidden="true">↗</span>
              </a>
            </header>
            <div class="collection-toolbar">
              <span class="section-label">ALL GENERATIONS</span>
              <p id="notice" role="status" aria-live="polite">
                {message ||
                  `${items.length} generation${items.length === 1 ? '' : 's'} shown${more ? ' · more available' : ''}`}
              </p>
            </div>
            <div id="grid" aria-label="Saved generations" aria-busy="false">
              {items.map((item) => (
                <GenerationCardView
                  key={`${item.draft_id}/${item.request_id}`}
                  item={item}
                  onDelete={select}
                />
              ))}
            </div>
            {!items.length && (
              <section id="empty-state" class="empty-state">
                <span class="empty-symbol" aria-hidden="true">
                  ✳
                </span>
                <h2>Your collection starts here.</h2>
                <p>
                  Your saved compositions will appear here. Start with a scene and a
                  person in your ChatGPT conversation.
                </p>
                <span class="empty-note">Create in chat. Collect here.</span>
              </section>
            )}
            <div class="pagination">
              {handle.props.requestCursor && (
                <a
                  class="button button-secondary"
                  href={studioRoutes.generations.href()}
                >
                  Back to newest
                </a>
              )}
              {more && (
                <a id="more" class="button button-secondary" href={more}>
                  Next generations <span aria-hidden="true">→</span>
                </a>
              )}
            </div>
            <PageFooter />
          </div>
          <DeleteDialog
            selected={selected}
            onClose={() => {
              selected = null;
              void handle.update();
            }}
            returnTo={studioRoutes.generations.href()}
          />
        </main>
      );
    };
  },
);
