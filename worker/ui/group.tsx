import { Effect } from 'effect';
import { clientEntry, on } from 'remix/component';
import type { Handle } from 'remix/component';
import type { GroupItem, GroupState } from '../shared/view-models.ts';
import { previewSourceSet } from '../shared/preview-images.ts';
import { DeleteDialog, type DeletionTarget } from './delete-dialog.tsx';
import { PageFooter } from './layout.tsx';
import { refreshFrame, startPolling, updateView } from './effects.ts';
import { studioRoutes } from './routes.ts';
function GroupItemView(
  handle: Handle<{ item: GroupItem; onDelete: (item: GroupItem) => void }>,
) {
  let unavailable = false;
  return () => {
    const item = handle.props.item;
    return (
      <article class="group-item">
        <div class="item-heading">
          <h2>Image {item.index}</h2>
          <span class="state-pill">{item.status}</span>
        </div>
        <div class="item-preview">
          {item.status === 'Ready' && item.image_url && !unavailable ? (
            <img
              alt={`Generated composition ${item.index}`}
              loading="lazy"
              decoding="async"
              sizes="auto, (max-width: 760px) calc(100vw - 44px), (max-width: 1100px) calc((100vw - 300px) / 2), 500px"
              srcset={previewSourceSet(item.image_url, 'detail')}
              src={item.image_url}
              mix={on('error', () => {
                unavailable = true;
                void handle.update();
              })}
            />
          ) : unavailable ? (
            'Preview unavailable. You can still download the original.'
          ) : (
            item.error ||
            (
              {
                Queued: 'Waiting to be submitted from your conversation.',
                Deleted: 'This image was deleted.',
                Unknown: 'Submission outcome is uncertain. Do not resubmit this item.',
              } as Record<string, string>
            )[item.status] ||
            'Your image is being generated.'
          )}
        </div>
        <div class="item-actions">
          {item.download_url && (
            <a class="button button-primary" href={item.download_url} download>
              Download original
            </a>
          )}
          {!['Deleted', 'Queued'].includes(item.status) && (
            <button
              type="button"
              class="text-button"
              aria-label={`Delete image ${item.index}`}
              mix={on('click', () => handle.props.onDelete(item))}
            >
              Delete image
            </button>
          )}
        </div>
      </article>
    );
  };
}
function progress(state: GroupState) {
  if (state.submission_remaining)
    return `${state.counts.queued} images are queued. Continue your ChatGPT conversation to submit the remaining items.`;
  if (state.poll_errors?.length)
    return 'Some status checks could not complete. Saved images remain available; checking again…';
  if (state.polling.continue_polling)
    return `${state.counts.ready} of ${state.count} ready. Updating automatically…`;
  if (state.counts.unknown)
    return 'Some submissions need attention. Their outcome is uncertain; do not submit them again.';
  if (state.counts.failed)
    return `${state.counts.ready} ready · ${state.counts.failed} unsuccessful. No failed items are retried automatically.`;
  return state.counts.deleted === state.count
    ? 'All images in this group have been deleted.'
    : 'Your group is ready.';
}
export const Group = clientEntry(
  '/assets/studio.js#Group',
  function Group(handle: Handle<{ state: GroupState; message?: string }>) {
    let selected: DeletionTarget | null = null,
      busy = false,
      error = '',
      previous = handle.props.state;
    const select = (item: DeletionTarget) => {
      selected = item;
      void handle.update();
    };
    const refresh = Effect.gen(function* () {
      if (busy || selected) return;
      busy = true;
      yield* updateView(handle);
      const body = new FormData();
      body.set('poll_cursor', String(handle.props.state.next_poll_cursor ?? 0));
      yield* refreshFrame(handle.frame, {
        src: studioRoutes.pollGroup.href({
          draftId: handle.props.state.draft_id,
          requestId: handle.props.state.request_id,
        }),
        method: 'POST',
        body,
      }).pipe(
        Effect.catchTag('ViewRequestError', (failure) =>
          Effect.sync(() => {
            error = failure.message;
          }),
        ),
        Effect.ensuring(
          Effect.sync(() => {
            busy = false;
          }).pipe(Effect.andThen(updateView(handle))),
        ),
      );
    });
    handle.queueTask(() =>
      startPolling(
        handle,
        Effect.gen(function* () {
          while (!handle.signal.aborted) {
            yield* Effect.sleep('2500 millis');
            if (handle.props.state.polling.continue_polling) yield* refresh;
          }
        }),
      ),
    );
    return () => {
      const { state, message } = handle.props;
      if (state !== previous) {
        previous = state;
        selected = null;
        error = '';
      }
      return (
        <main
          id="main"
          class="workspace"
          data-draft={state.draft_id}
          data-request={state.request_id}
        >
          <div class="page">
            <div class="page-topline">
              <a href={studioRoutes.generations.href()}>← Back to generations</a>
              <span class="private-label">Private generation group</span>
            </div>
            <header class="page-heading">
              <div>
                <p class="eyebrow">ONE IDEA. MORE POSSIBILITIES.</p>
                <h1>
                  Your generation group<span class="heading-dot">.</span>
                </h1>
                <p class="intro" id="group-summary">
                  {state.count} images · {state.counts.ready} ready · {state.resolution}{' '}
                  resolution
                </p>
              </div>
              <button
                id="delete-group"
                type="button"
                class="button button-secondary"
                mix={on('click', () => select(state))}
              >
                Delete group
              </button>
            </header>
            <div class="group-toolbar">
              <p id="notice" role="status" aria-live="polite">
                {error || message || progress(state)}
              </p>
              <button
                id="refresh"
                type="button"
                class="button button-secondary"
                disabled={busy}
                mix={on('click', (_event, signal) => {
                  Effect.runFork(refresh, { signal });
                })}
              >
                Refresh status
              </button>
            </div>
            <div
              id="group-items"
              aria-label="Images in this generation group"
              aria-busy={busy ? 'true' : 'false'}
            >
              {state.items.map((item) => (
                <GroupItemView key={item.request_id} item={item} onDelete={select} />
              ))}
            </div>
            <details class="group-prompt">
              <summary>Generation prompt</summary>
              <p>
                All images use this group's saved prompt, references and resolution.
              </p>
              <pre id="group-prompt">
                {state.prompt_details.text || 'No prompt available.'}
              </pre>
            </details>
            <p class="save-note">
              Download saves the untouched full-resolution original. On iPhone or iPad,
              choose Save Image or Save to Files in the share sheet when available.
            </p>
            <PageFooter />
          </div>
          <DeleteDialog
            selected={selected}
            onClose={() => {
              selected = null;
              void handle.update();
            }}
            returnTo={studioRoutes.group.href({
              draftId: state.draft_id,
              requestId: state.request_id,
            })}
          />
        </main>
      );
    };
  },
);
