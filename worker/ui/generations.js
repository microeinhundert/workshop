import { createDeleteDialog } from './delete-dialog.js';
import { GalleryState } from './gallery-state.js';
import { renderGalleryCards } from './gallery-view.js';
import { callTool as tool } from './api.js';

const grid = document.getElementById('grid'),
  notice = document.getElementById('notice');
const more = document.getElementById('more'),
  retry = document.getElementById('retry');
const emptyState = document.getElementById('empty-state');
let gallery = new GalleryState();
let busy = false;

const selectForDeletion = createDeleteDialog((item) => {
  gallery = gallery.remove(item);
  render();
  notice.textContent =
    item.kind === 'bulk' ? 'Generation group deleted.' : 'Generation deleted.';
  notice.tabIndex = -1;
  notice.focus();
});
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
load();
