import { callTool } from './api.js';
import { createBatchView } from './batch-view.js';
import { createDeleteDialog } from './delete-dialog.js';

const root = document.getElementById('main');
const ref = { draft_id: root.dataset.draft, request_id: root.dataset.request };
const notice = document.getElementById('notice');
const refresh = document.getElementById('refresh');
const removeGroup = document.getElementById('delete-group');
const grid = document.getElementById('group-items');
let current,
  timer,
  busy = false,
  cursor = 0,
  reloadRequested = false,
  disposed = false;
const selectForDeletion = createDeleteDialog(async (item) => {
  if (item.kind === 'bulk') {
    location.href = '/generations';
    return;
  }
  await load(false);
});
const renderItems = createBatchView(grid, selectForDeletion);

async function load(poll = true) {
  if (disposed) return;
  if (busy) {
    if (!poll) reloadRequested = true;
    return;
  }
  clearTimeout(timer);
  busy = true;
  refresh.disabled = true;
  try {
    current = await callTool(poll ? 'compose_poll_bulk' : 'compose_bulk_status', {
      ...ref,
      ...(poll ? { poll_cursor: cursor } : {}),
    });
    cursor = current.next_poll_cursor ?? cursor;
    renderItems(current.items);
    document.getElementById('group-summary').textContent =
      `${current.count} images · ${current.counts.ready} ready · ${current.resolution} resolution`;
    document.getElementById('group-prompt').textContent =
      current.prompt_details?.text || 'No prompt available.';
    notice.textContent = current.submission_remaining
      ? `${current.counts.queued} images are queued. Continue your ChatGPT conversation to submit the remaining items.`
      : current.polling.continue_polling
        ? `${current.counts.ready} of ${current.count} ready. Updating automatically…`
        : current.counts.unknown
          ? 'Some submissions need attention. Their outcome is uncertain; do not submit them again.'
          : current.counts.failed
            ? `${current.counts.ready} ready · ${current.counts.failed} unsuccessful. No failed items are retried automatically.`
            : current.counts.deleted === current.count
              ? 'All images in this group have been deleted.'
              : 'Your group is ready.';
    if (current.poll_errors?.length)
      notice.textContent =
        'Some status checks could not complete. Saved images remain available; checking again…';
    removeGroup.disabled = false;
    if (!disposed && current.polling.continue_polling)
      timer = setTimeout(() => load(true), 2500);
  } catch (error) {
    notice.textContent = error.message;
  } finally {
    busy = false;
    refresh.disabled = false;
    grid.setAttribute('aria-busy', 'false');
    if (reloadRequested && !disposed) {
      reloadRequested = false;
      clearTimeout(timer);
      timer = setTimeout(() => load(false), 0);
    }
  }
}
refresh.addEventListener('click', () => load(true));
removeGroup.addEventListener('click', () => {
  if (current) selectForDeletion(current);
});
window.addEventListener('pagehide', () => {
  disposed = true;
  clearTimeout(timer);
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    disposed = false;
    load(false);
  }
});
load(false).then(() => {
  if (!disposed && current?.polling.continue_polling) {
    clearTimeout(timer);
    timer = setTimeout(() => load(true), 1000);
  }
});
