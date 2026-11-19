import { Array, Effect, HashSet, MutableRef, Option, Predicate, Record } from 'effect';
import { clientEntry, type Handle, on } from 'remix/component';

import type { GroupItemSchema, GroupStateSchema } from '@/features/generations/model/group-views';
import { DeleteDialog, type DeletionTarget } from '@/features/generations/ui/delete-dialog';
import { previewSourceSet } from '@/shared/lib/preview-images';
import { isPresentText, textOr } from '@/shared/lib/text';
import type { BulkCounts } from '@/shared/model/view-models';
import { refreshFrame, startPolling, updateView } from '@/shared/ui/effects';
import { PageFooter } from '@/shared/ui/page-layout';
import { studioClientEntry, studioRoutes } from '@/shared/ui/routes';
import { mergeState } from '@/shared/ui/state';

/**
 * A generation group's state as the page receives it.
 */
type GroupState = typeof GroupStateSchema.Encoded;

/**
 * A group member as the page receives it.
 */
type GroupItem = typeof GroupItemSchema.Encoded;

/**
 * Props of one group member card: the member and the delete request handler.
 */
interface GroupItemProps {
  readonly item: GroupItem;
  readonly onDelete: (item: GroupItem) => void;
}

/**
 * Props of the group page: the group state and an optional notice from the last action.
 */
interface GroupProps {
  readonly message?: string;
  readonly state: GroupState;
}

/**
 * Page state shared by the refresh loop and the event handlers across renders.
 */
interface GroupViewState {
  readonly busy: boolean;
  readonly error: string;
  readonly previous: GroupState;
  readonly selected: DeletionTarget | null;
}

/**
 * What the group page's render helpers need: the handle, its state, and the selection and refresh actions.
 */
interface GroupPageView {
  readonly closeDialog: () => void;
  readonly handle: Handle<GroupProps>;
  readonly refresh: Effect.Effect<void>;
  readonly select: (item: DeletionTarget) => void;
  readonly view: MutableRef.MutableRef<GroupViewState>;
}

/**
 * Pause between automatic status refreshes while members are still generating.
 */
const AUTO_REFRESH_INTERVAL = '2500 millis';

/**
 * Responsive `sizes` for member previews, matching the group grid's column widths.
 */
const DETAIL_PREVIEW_SIZES = 'auto, (max-width: 760px) calc(100vw - 44px), (max-width: 1100px) calc((100vw - 300px) / 2), 500px';

/**
 * Member statuses that offer no delete button: already deleted, or not submitted yet.
 */
const UNDELETABLE_STATUSES = HashSet.make('Deleted', 'Queued');

/**
 * Explanations shown in place of a preview for members that have no image.
 */
const ITEM_STATUS_NOTES: Record.ReadonlyRecord<string, string> = {
  Deleted: 'This image was deleted.',
  Queued: 'Waiting to be submitted from your conversation.',
  Unknown: 'Submission outcome is uncertain. Do not resubmit this item.',
};

/**
 * Explains a member without an image: its provider error, a known status note, or that it is generating.
 */
const itemStatusNote = (item: GroupItem) => {
  if (isPresentText(item.error)) {
    return item.error;
  }

  return Option.getOrElse(Record.get(ITEM_STATUS_NOTES, item.status), () => {
    return 'Your image is being generated.';
  });
};

/**
 * The member's preview image, or explanatory text when it has none or the preview failed to load.
 */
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

/**
 * Progress text for a group that has settled, reporting failures, uncertain submissions or deletion.
 */
const settledProgress = (counts: BulkCounts, count: number) => {
  if (counts.unknown > 0) {
    return 'Some submissions need attention. Their outcome is uncertain; do not submit them again.';
  }

  if (counts.failed > 0) {
    return `${counts.ready} ready · ${counts.failed} unsuccessful. No failed items are retried automatically.`;
  }

  if (counts.deleted === count) {
    return 'All images in this group have been deleted.';
  }

  return 'Your group is ready.';
};

/**
 * Progress text for the group: pending submissions, failed checks and active polling come before the
 * settled outcome.
 */
const progress = (state: GroupState) => {
  const { counts } = state;

  if (state.submission_remaining) {
    return `${counts.queued} images are queued. Continue your ChatGPT conversation to submit the remaining items.`;
  }

  if (Option.exists(Option.fromUndefinedOr(state.poll_errors), Array.isReadonlyArrayNonEmpty)) {
    return 'Some status checks could not complete. Saved images remain available; checking again…';
  }

  if (state.polling.continue_polling) {
    return `${counts.ready} of ${state.count} ready. Updating automatically…`;
  }

  return settledProgress(counts, state.count);
};

/**
 * The member's download link and delete button, each shown only when it applies.
 */
const itemActions = (handle: Handle<GroupItemProps>) => {
  const { item } = handle.props;

  return (
    <div class="item-actions">
      {isPresentText(item.download_url) && (
        <a class="button button-primary" download href={item.download_url}>
          Download original
        </a>
      )}
      {!HashSet.has(UNDELETABLE_STATUSES, item.status) && (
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
  );
};

/**
 * One member card with its status, preview and actions.
 */
const GroupItemView = (handle: Handle<GroupItemProps>) => {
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

    return (
      <article class="group-item">
        <div class="item-heading">
          <h2>Image {item.index}</h2>
          <span class="state-pill">{item.status}</span>
        </div>
        <div class="item-preview">{itemPreview(item, unavailable, markUnavailable)}</div>
        {itemActions(handle)}
      </article>
    );
  };
};

/**
 * The request that polls the next slice of members, continuing from the group's poll cursor.
 */
const pollRequest = (state: GroupState) => {
  const body = new FormData();
  body.set('poll_cursor', String(state.next_poll_cursor ?? 0));

  return {
    body,
    method: 'POST' as const,
    src: studioRoutes.forms.pollGroup.href({ draftId: state.draft_id, requestId: state.request_id }),
  };
};

/**
 * Polls the group once and reloads the page frame. It is skipped while a refresh is running or the delete
 * dialog is open, and shows request errors in the notice.
 */
const refreshGroup = (handle: Handle<GroupProps>, view: MutableRef.MutableRef<GroupViewState>) => {
  return Effect.gen(function* () {
    const { busy, selected } = MutableRef.get(view);

    if (busy || Predicate.isNotNull(selected)) {
      return;
    }

    mergeState(view, { busy: true });
    yield* updateView(handle);

    const finish = Effect.sync(() => {
      mergeState(view, { busy: false });
    }).pipe(Effect.andThen(updateView(handle)));

    yield* refreshFrame(handle.frame, pollRequest(handle.props.state)).pipe(
      Effect.catchTag('ViewRequestError', (failure) => {
        return Effect.sync(() => {
          mergeState(view, { error: failure.message });
        });
      }),
      Effect.ensuring(finish),
    );
  });
};

/**
 * Refreshes the group at a fixed interval while it reports active polling, until the component is removed.
 */
const autoRefresh = (handle: Handle<GroupProps>, refresh: Effect.Effect<void>) => {
  /**
   * Waits one interval, then refreshes when the group still reports active polling.
   */
  const tick = Effect.gen(function* () {
    yield* Effect.sleep(AUTO_REFRESH_INTERVAL);

    if (handle.props.state.polling.continue_polling) {
      yield* refresh;
    }
  });

  return tick.pipe(
    Effect.repeat({
      while: () => {
        return !handle.signal.aborted;
      },
    }),
    Effect.asVoid,
  );
};

/**
 * The page heading with the group summary and the button that deletes the whole group.
 */
const groupHeader = (state: GroupState, select: (item: DeletionTarget) => void) => {
  return (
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
  );
};

/**
 * The status notice and manual refresh button; refresh errors win over notices and progress text.
 */
const groupToolbar = ({ handle, refresh, view }: GroupPageView) => {
  const { message, state } = handle.props;
  const { busy, error } = MutableRef.get(view);

  return (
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
  );
};

/**
 * The grid of member cards.
 */
const groupItems = ({ handle, select, view }: GroupPageView) => {
  return (
    <div aria-busy={MutableRef.get(view).busy ? 'true' : 'false'} aria-label="Images in this generation group" id="group-items">
      {Array.map(handle.props.state.items, (item) => {
        return <GroupItemView item={item} key={item.request_id} onDelete={select} />;
      })}
    </div>
  );
};

/**
 * The collapsible prompt every member of the group was generated from.
 */
const groupPrompt = (state: GroupState) => {
  return (
    <details class="group-prompt">
      <summary>Generation prompt</summary>
      <p>All images use this group's saved prompt, references and resolution.</p>
      <pre id="group-prompt">{textOr(state.prompt_details.text, 'No prompt available.')}</pre>
    </details>
  );
};

/**
 * The whole group page, including the delete confirmation dialog.
 */
const groupPage = (page: GroupPageView) => {
  const { closeDialog, handle, select, view } = page;
  const { state } = handle.props;

  return (
    <main class="workspace" data-draft={state.draft_id} data-request={state.request_id} id="main">
      <div class="page">
        <div class="page-topline">
          <a href={studioRoutes.pages.generations.href()}>← Back to generations</a>
          <span class="private-label">Private generation group</span>
        </div>
        {groupHeader(state, select)}
        {groupToolbar(page)}
        {groupItems(page)}
        {groupPrompt(state)}
        <p class="save-note">Download saves the untouched full-resolution original. On iPhone or iPad, choose Save Image or Save to Files in the share sheet when available.</p>
        <PageFooter />
      </div>
      <DeleteDialog onClose={closeDialog} returnTo={studioRoutes.pages.group.href({ draftId: state.draft_id, requestId: state.request_id })} selected={MutableRef.get(view).selected} />
    </main>
  );
};

/**
 * The page for one generation group, refreshing member status automatically while generation runs.
 */
const GroupView = (handle: Handle<GroupProps>) => {
  const view = MutableRef.make<GroupViewState>({ busy: false, error: '', previous: handle.props.state, selected: null });
  const refresh = refreshGroup(handle, view);

  /**
   * Opens the delete confirmation for the group or one member.
   */
  const select = (item: DeletionTarget) => {
    mergeState(view, { selected: item });
    void handle.update();
  };

  /**
   * Clears the selection after the delete dialog closed.
   */
  const closeDialog = () => {
    mergeState(view, { selected: null });
    void handle.update();
  };

  handle.queueTask(() => {
    startPolling(handle, autoRefresh(handle, refresh));
  });

  return () => {
    if (handle.props.state !== MutableRef.get(view).previous) {
      mergeState(view, { error: '', previous: handle.props.state, selected: null });
    }

    return groupPage({ closeDialog, handle, refresh, select, view });
  };
};

/**
 * The group page, hydrated in the browser from the Studio client bundle.
 */
export const Group = clientEntry(studioClientEntry('Group'), GroupView);
