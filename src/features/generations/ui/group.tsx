import { Effect, Option, Record } from 'effect';
import { clientEntry, on, type Handle } from 'remix/component';

import { isPresentText, textOr } from '@/features/generations/model/text';
import { DeleteDialog, type DeletionTarget } from '@/features/generations/ui/delete-dialog';
import { previewSourceSet } from '@/shared/lib/preview-images';
import type { GroupItem, GroupState } from '@/shared/model/view-models';
import { refreshFrame, startPolling, updateView } from '@/shared/ui/effects';
import { PageFooter } from '@/shared/ui/page-layout';
import { studioRoutes } from '@/shared/ui/routes';

interface GroupItemProps {
  item: GroupItem;
  onDelete: (item: GroupItem) => void;
}

interface GroupProps {
  message?: string;
  state: GroupState;
}

const AUTO_REFRESH_INTERVAL = '2500 millis';
const DETAIL_PREVIEW_SIZES = 'auto, (max-width: 760px) calc(100vw - 44px), (max-width: 1100px) calc((100vw - 300px) / 2), 500px';
const UNDELETABLE_STATUSES = new Set(['Deleted', 'Queued']);
const ITEM_STATUS_NOTES: Record.ReadonlyRecord<string, string> = {
  Deleted: 'This image was deleted.',
  Queued: 'Waiting to be submitted from your conversation.',
  Unknown: 'Submission outcome is uncertain. Do not resubmit this item.',
};

const itemStatusNote = (item: GroupItem) => {
  if (isPresentText(item.error)) {
    return item.error;
  }
  return Option.getOrElse(Record.get(ITEM_STATUS_NOTES, item.status), () => {
    return 'Your image is being generated.';
  });
};

const itemPreview = (item: GroupItem, unavailable: boolean, onError: () => void) => {
  if (unavailable) {
    return 'Preview unavailable. You can still download the original.';
  }
  if (item.status !== 'Ready' || !isPresentText(item.image_url)) {
    return itemStatusNote(item);
  }
  return (
    <img alt={`Generated composition ${item.index}`} loading="lazy" decoding="async" sizes={DETAIL_PREVIEW_SIZES} srcset={previewSourceSet(item.image_url, 'detail')} src={item.image_url} mix={on('error', onError)} />
  );
};

const progress = (state: GroupState) => {
  const { counts } = state;
  if (state.submission_remaining) {
    return `${counts.queued} images are queued. Continue your ChatGPT conversation to submit the remaining items.`;
  }
  if (state.poll_errors !== undefined && state.poll_errors.length > 0) {
    return 'Some status checks could not complete. Saved images remain available; checking again…';
  }
  if (state.polling.continue_polling) {
    return `${counts.ready} of ${state.count} ready. Updating automatically…`;
  }
  if (counts.unknown > 0) {
    return 'Some submissions need attention. Their outcome is uncertain; do not submit them again.';
  }
  if (counts.failed > 0) {
    return `${counts.ready} ready · ${counts.failed} unsuccessful. No failed items are retried automatically.`;
  }
  if (counts.deleted === state.count) {
    return 'All images in this group have been deleted.';
  }
  return 'Your group is ready.';
};

const GroupItemView = (handle: Handle<GroupItemProps>) => {
  let unavailable = false;
  const markUnavailable = () => {
    unavailable = true;
    void handle.update();
  };
  return () => {
    const { item } = handle.props;
    return (
      <article class="group-item">
        <div class="item-heading">
          <h2>Image {item.index}</h2>
          <span class="state-pill">{item.status}</span>
        </div>
        <div class="item-preview">{itemPreview(item, unavailable, markUnavailable)}</div>
        <div class="item-actions">
          {isPresentText(item.download_url) && (
            <a class="button button-primary" href={item.download_url} download>
              Download original
            </a>
          )}
          {!UNDELETABLE_STATUSES.has(item.status) && (
            <button
              type="button"
              class="text-button"
              aria-label={`Delete image ${item.index}`}
              mix={on('click', () => {
                handle.props.onDelete(item);
              })}
            >
              Delete image
            </button>
          )}
        </div>
      </article>
    );
  };
};

const GroupView = (handle: Handle<GroupProps>) => {
  let selected: DeletionTarget | null = null;
  let busy = false;
  let error = '';
  let previous = handle.props.state;

  const select = (item: DeletionTarget) => {
    selected = item;
    void handle.update();
  };

  const closeDialog = () => {
    selected = null;
    void handle.update();
  };

  const refresh = Effect.gen(function* () {
    if (busy || selected !== null) {
      return;
    }
    busy = true;
    yield* updateView(handle);
    const { state } = handle.props;
    const body = new FormData();
    body.set('poll_cursor', String(state.next_poll_cursor ?? 0));
    const finish = Effect.sync(() => {
      busy = false;
    }).pipe(Effect.andThen(updateView(handle)));
    yield* refreshFrame(handle.frame, {
      body,
      method: 'POST',
      src: studioRoutes.pollGroup.href({ draftId: state.draft_id, requestId: state.request_id }),
    }).pipe(
      Effect.catchTag('ViewRequestError', (failure) => {
        return Effect.sync(() => {
          error = failure.message;
        });
      }),
      Effect.ensuring(finish),
    );
  });

  const autoRefresh = Effect.gen(function* () {
    while (!handle.signal.aborted) {
      yield* Effect.sleep(AUTO_REFRESH_INTERVAL);
      if (handle.props.state.polling.continue_polling) {
        yield* refresh;
      }
    }
  });

  handle.queueTask(() => {
    startPolling(handle, autoRefresh);
  });

  return () => {
    const { message, state } = handle.props;
    if (state !== previous) {
      previous = state;
      selected = null;
      error = '';
    }
    return (
      <main id="main" class="workspace" data-draft={state.draft_id} data-request={state.request_id}>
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
                {state.count} images · {state.counts.ready} ready · {state.resolution} resolution
              </p>
            </div>
            <button
              id="delete-group"
              type="button"
              class="button button-secondary"
              mix={on('click', () => {
                select(state);
              })}
            >
              Delete group
            </button>
          </header>
          <div class="group-toolbar">
            <p id="notice" role="status" aria-live="polite">
              {textOr(error, textOr(message, progress(state)))}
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
          <div id="group-items" aria-label="Images in this generation group" aria-busy={busy ? 'true' : 'false'}>
            {state.items.map((item) => {
              return <GroupItemView key={item.request_id} item={item} onDelete={select} />;
            })}
          </div>
          <details class="group-prompt">
            <summary>Generation prompt</summary>
            <p>All images use this group's saved prompt, references and resolution.</p>
            <pre id="group-prompt">{textOr(state.prompt_details.text, 'No prompt available.')}</pre>
          </details>
          <p class="save-note">Download saves the untouched full-resolution original. On iPhone or iPad, choose Save Image or Save to Files in the share sheet when available.</p>
          <PageFooter />
        </div>
        <DeleteDialog selected={selected} onClose={closeDialog} returnTo={studioRoutes.group.href({ draftId: state.draft_id, requestId: state.request_id })} />
      </main>
    );
  };
};

export const Group = clientEntry('/assets/studio.js#Group', GroupView);
