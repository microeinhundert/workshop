import { callTool as tool } from './api.js';

const grid = document.getElementById('grid'),
  notice = document.getElementById('notice');
const more = document.getElementById('more'),
  retry = document.getElementById('retry');
const dialog = document.getElementById('delete-dialog'),
  confirmButton = document.getElementById('confirm');
const cancelButton = document.getElementById('cancel'),
  deleteError = document.getElementById('delete-error');
const items = new Map();
let cursor,
  selected,
  busy = false;
function key(item) {
  return `${item.draft_id}/${item.request_id}`;
}
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
function render() {
  grid.replaceChildren();
  const sorted = [...items.values()].sort((a, b) =>
    (b.created || '').localeCompare(a.created || ''),
  );
  for (const item of sorted) {
    const card = element('article');
    const preview = element(item.view_url ? 'a' : 'div', 'preview');
    if (item.view_url) {
      preview.href = item.view_url;
      preview.setAttribute('aria-label', 'View composition');
      const image = element('img');
      image.src = item.image_url;
      image.alt = 'Generated person composition';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.addEventListener('error', () =>
        preview.replaceChildren(element('span', '', 'Preview unavailable')),
      );
      preview.append(image);
    } else preview.textContent = item.status;
    const body = element('div', 'body');
    body.append(element('h2', '', 'Person composition'));
    const time = element('time');
    if (item.created) {
      time.dateTime = item.created;
      time.textContent = new Date(item.created).toLocaleString();
    }
    body.append(time, element('span', 'status', ` · ${item.status}`));
    body.append(
      element(
        'p',
        'prompt',
        item.prompt ? item.prompt.slice(0, 180) : 'No caption saved',
      ),
    );
    const actions = element('div', 'actions');
    if (item.view_url) {
      const view = element('a', 'view', 'View image');
      view.href = item.view_url;
      actions.append(view);
    }
    const remove = element('button', 'delete', 'Delete');
    remove.addEventListener('click', () => {
      selected = item;
      deleteError.textContent = '';
      dialog.showModal();
      cancelButton.focus();
    });
    actions.append(remove);
    body.append(actions);
    card.append(preview, body);
    grid.append(card);
  }
  notice.textContent = items.size
    ? `${items.size} generation${items.size === 1 ? '' : 's'} shown${cursor ? ' · more available' : ''}`
    : cursor
      ? 'No generations on this page. Load more to continue.'
      : 'No saved generations yet.';
  more.hidden = !cursor;
}
async function load() {
  if (busy) return;
  busy = true;
  more.disabled = true;
  retry.hidden = true;
  try {
    const page = await tool('compose_generations', cursor ? { cursor } : {});
    for (const item of page.generations) items.set(key(item), item);
    cursor = page.next_cursor;
    render();
  } catch (error) {
    notice.textContent = error.message;
    retry.hidden = false;
  } finally {
    busy = false;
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
    items.delete(key(selected));
    dialog.close();
    render();
    notice.textContent = 'Generation deleted.';
  } catch (error) {
    deleteError.textContent = error.message;
  } finally {
    confirmButton.disabled = false;
    cancelButton.disabled = false;
  }
});
load();
