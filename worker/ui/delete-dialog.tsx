import { Effect } from 'effect';
import { on, ref } from 'remix/component';
import type { Handle } from 'remix/component';
import { refreshFrame, updateView } from './effects.ts';
import { studioRoutes } from './routes.ts';
export interface DeletionTarget {
  draft_id: string;
  request_id: string;
  kind?: string;
  count?: number;
}
interface Props {
  selected: DeletionTarget | null;
  onClose: () => void;
  returnTo: string;
}
export function DeleteDialog(handle: Handle<Props>) {
  let dialog: HTMLDialogElement | undefined, cancel: HTMLButtonElement | undefined;
  let busy = false,
    error = '',
    shown: string | null = null;
  const close = () => {
    if (busy) return;
    dialog?.close();
    shown = null;
    handle.props.onClose();
  };
  return () => {
    const item = handle.props.selected,
      group = item?.kind === 'bulk';
    const key = item ? `${item.draft_id}/${item.request_id}` : null;
    if (key && key !== shown)
      handle.queueTask(() => {
        shown = key;
        error = '';
        dialog?.showModal();
        cancel?.focus();
      });
    if (!key && shown)
      handle.queueTask(() => {
        dialog?.close();
        shown = null;
      });
    const action = item
      ? (group ? studioRoutes.deleteGroup : studioRoutes.deleteGeneration).href({
          draftId: item.draft_id,
          requestId: item.request_id,
        })
      : undefined;
    return (
      <dialog
        id="delete-dialog"
        aria-labelledby="delete-title"
        aria-describedby="delete-description"
        mix={[
          ref((node) => {
            dialog = node;
          }),
          on('cancel', (event) => {
            event.preventDefault();
            close();
          }),
        ]}
      >
        <span class="dialog-icon" aria-hidden="true">
          −
        </span>
        <p class="eyebrow">MANAGE GENERATION</p>
        <h2 id="delete-title">
          {group
            ? `Delete this ${item?.count}-image group?`
            : 'Delete this generation?'}
        </h2>
        <p id="delete-description">
          {group
            ? 'This permanently removes every saved image in this group and prevents queued items from being submitted. Drafts and references stay. Running BFL jobs are not cancelled or refunded.'
            : 'This permanently removes its saved image and history entry. Drafts and reference photos stay. This does not cancel a BFL job or refund its charge.'}
        </p>
        <p id="delete-error" role="alert">
          {error}
        </p>
        <form
          action={action}
          method="post"
          mix={on('submit', (event, signal) => {
            event.preventDefault();
            if (busy || !item) return;
            busy = true;
            error = '';
            const body = new FormData(event.currentTarget);
            void handle.update();
            Effect.runFork(
              refreshFrame(handle.frame, { src: action, method: 'POST', body }).pipe(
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
              ),
              { signal },
            );
          })}
        >
          <input type="hidden" name="returnTo" value={handle.props.returnTo} />
          <div class="actions">
            <button
              id="cancel"
              type="button"
              class="button button-secondary"
              disabled={busy}
              mix={[
                ref((node) => {
                  cancel = node;
                }),
                on('click', close),
              ]}
            >
              {group ? 'Keep group' : 'Keep generation'}
            </button>
            <button
              id="confirm"
              type="submit"
              class="button button-danger"
              disabled={busy}
            >
              {group ? 'Delete group' : 'Delete generation'}
            </button>
          </div>
        </form>
      </dialog>
    );
  };
}
