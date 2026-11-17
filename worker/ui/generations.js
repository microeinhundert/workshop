import { GalleryState } from './gallery-state.js';
import { renderGalleryCards } from './gallery-view.js';
import { callTool as tool } from './api.js';

const grid = document.getElementById('grid'),
  notice = document.getElementById('notice');
const more = document.getElementById('more'),
  retry = document.getElementById('retry');
const dialog = document.getElementById('delete-dialog'),
  confirmButton = document.getElementById('confirm');
const cancelButton = document.getElementById('cancel'),
  deleteError = document.getElementById('delete-error');
const emptyState = document.getElementById('empty-state');
let gallery = new GalleryState();
let selected,
  busy = false;

function selectForDeletion(item) {
  selected = item;
  deleteError.textContent = '';
  dialog.showModal();
  cancelButton.focus();
}
function render() {
  renderGalleryCards(grid, gallery.entries, selectForDeletion);
  notice.textContent = gallery.notice;
  emptyState.hidden = gallery.size > 0 || !!gallery.cursor;
  more.hidden = !gallery.cursor;
}
async function load() {
  if (busy) return;
  busy = true;
  grid.setAttribute('aria-busy', 'true');
  more.disabled = true;
  retry.hidden = true;
  try {
    const page = await tool(
      'compose_generations',
      gallery.cursor ? { cursor: gallery.cursor } : {},
    );
    gallery = gallery.append(page);
    render();
  } catch (error) {
    notice.textContent = error.message;
    retry.hidden = false;
  } finally {
    busy = false;
    grid.setAttribute('aria-busy', 'false');
    more.disabled = false;
  }
}
more.addEventListener('click', load);
retry.addEventListener('click', load);
cancelButton.addEventListener('click', () => dialog.close());
dialog.addEventListener('cancel', (event) => {
  if (confirmButton.disabled) event.preventDefault();
});
confirmButton.addEventListener('click', async () => {
  if (!selected || confirmButton.disabled) return;
  confirmButton.disabled = true;
  cancelButton.disabled = true;
  deleteError.textContent = '';
  try {
    await tool('compose_delete_generation', {
      draft_id: selected.draft_id,
      request_id: selected.request_id,
    });
    gallery = gallery.remove(selected);
    selected = null;
    dialog.close();
    render();
    notice.textContent = 'Generation deleted.';
    notice.tabIndex = -1;
    notice.focus();
  } catch (error) {
    deleteError.textContent = error.message;
  } finally {
    confirmButton.disabled = false;
    cancelButton.disabled = false;
  }
});
load();
