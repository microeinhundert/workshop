import { callTool } from './api.js';

/** Shared deletion UI; paid generation is never reachable from this dialog. */
export function createDeleteDialog(onDeleted) {
  const dialog = document.getElementById('delete-dialog');
  const confirm = document.getElementById('confirm');
  const cancel = document.getElementById('cancel');
  const error = document.getElementById('delete-error');
  let selected;
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', (event) => {
    if (confirm.disabled) event.preventDefault();
  });
  confirm.addEventListener('click', async () => {
    if (!selected || confirm.disabled) return;
    confirm.disabled = cancel.disabled = true;
    error.textContent = '';
    try {
      await callTool(
        selected.kind === 'bulk' ? 'compose_delete_bulk' : 'compose_delete_generation',
        {
          draft_id: selected.draft_id,
          request_id: selected.request_id,
        },
      );
      dialog.close();
      await onDeleted(selected);
      selected = null;
    } catch (failure) {
      error.textContent = failure.message;
    } finally {
      confirm.disabled = cancel.disabled = false;
    }
  });
  return (item) => {
    selected = item;
    const group = item.kind === 'bulk';
    document.getElementById('delete-title').textContent = group
      ? `Delete this ${item.count}-image group?`
      : 'Delete this generation?';
    document.getElementById('delete-description').textContent = group
      ? 'This permanently removes every saved image in this group and prevents queued items from being submitted. Drafts and references stay. Running BFL jobs are not cancelled or refunded.'
      : 'This permanently removes its saved image and history entry. Drafts and reference photos stay. This does not cancel a BFL job or refund its charge.';
    confirm.textContent = group ? 'Delete group' : 'Delete generation';
    cancel.textContent = group ? 'Keep group' : 'Keep generation';
    error.textContent = '';
    dialog.showModal();
    cancel.focus();
  };
}
