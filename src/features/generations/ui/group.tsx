import { Effect, Option, Record } from 'effect';
import { clientEntry, type Handle, on } from 'remix/component';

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
    <img alt={`Generated composition ${item.index}`} decoding="async" loading="lazy" mix={on('error', onError)} sizes={DETAIL_PREVIEW_SIZES} src={item.image_url} srcset={previewSourceSet(item.image_url, 'detail')} />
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
            <a class="button button-primary" download href={item.download_url}>
              Download original
            </a>
          )}
          {!UNDELETABLE_STATUSES.has(item.status) && (
            <button
              aria-label={`Delete image ${item.index}`}
              class="text-button"
              mix={on('click', () => {
                handle.props.onDelete(item);
              })}
              type="button"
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
      <main class="workspace" data-draft={state.draft_id} data-request={state.request_id} id="main">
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
              class="button button-secondary"
              id="delete-group"
              mix={on('click', () => {
                select(state);
              })}
              type="button"
            >
              Delete group
            </button>
          </header>
          <div class="group-toolbar">
            <p aria-live="polite" id="notice" role="status">
              {textOr(error, textOr(message, progress(state)))}
            </p>
            <button
              class="button button-secondary"
              disabled={busy}
              id="refresh"
              mix={on('click', (_event, signal) => {
                Effect.runFork(refresh, { signal });
              })}
              type="button"
            >
              Refresh status
            </button>
          </div>
          <div aria-busy={busy ? 'true' : 'false'} aria-label="Images in this generation group" id="group-items">
            {state.items.map((item) => {
              return <GroupItemView item={item} key={item.request_id} onDelete={select} />;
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
        <DeleteDialog onClose={closeDialog} returnTo={studioRoutes.group.href({ draftId: state.draft_id, requestId: state.request_id })} selected={selected} />
      </main>
    );
  };
};

export const Group = clientEntry('/assets/studio.js#Group', GroupView);
