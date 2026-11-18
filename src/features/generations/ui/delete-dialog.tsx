import { Effect, Option } from 'effect';
import { type Handle, on, ref } from 'remix/component';

import { refreshFrame, updateView } from '@/shared/ui/effects';
import { studioRoutes } from '@/shared/ui/routes';

export interface DeletionTarget {
  count?: number;
  draft_id: string;
  kind?: string;
  request_id: string;
}

interface Props {
  onClose: () => void;
  returnTo: string;
  selected: DeletionTarget | null;
}

const GROUP_DESCRIPTION = 'This permanently removes every saved image in this group and prevents queued items from being submitted. Drafts and references stay. Running BFL jobs are not cancelled or refunded.';

const GENERATION_DESCRIPTION = 'This permanently removes its saved image and history entry. Drafts and reference photos stay. This does not cancel a BFL job or refund its charge.';

const targetKey = (target: DeletionTarget | null) => {
  if (target === null) {
    return null;
  }
  return `${target.draft_id}/${target.request_id}`;
};

const deletionAction = (target: DeletionTarget) => {
  const route = target.kind === 'bulk' ? studioRoutes.deleteGroup : studioRoutes.deleteGeneration;
  return route.href({ draftId: target.draft_id, requestId: target.request_id });
};

export const DeleteDialog = (handle: Handle<Props>) => {
  let dialog: HTMLDialogElement | undefined;
  let cancel: HTMLButtonElement | undefined;
  let busy = false;
  let error = '';
  let shown: null | string = null;

  const close = () => {
    if (busy) {
      return;
    }
    dialog?.close();
    shown = null;
    handle.props.onClose();
  };

  const syncVisibility = (key: null | string) => {
    if (key !== null && key !== shown) {
      handle.queueTask(() => {
        shown = key;
        error = '';
        dialog?.showModal();
        cancel?.focus();
      });
    }
    if (key === null && shown !== null) {
      handle.queueTask(() => {
        dialog?.close();
        shown = null;
      });
    }
  };

  const submit = (form: HTMLFormElement, action: string | undefined, signal: AbortSignal) => {
    busy = true;
    error = '';
    const body = new FormData(form);
    void handle.update();
    const finish = Effect.sync(() => {
      busy = false;
    }).pipe(Effect.andThen(updateView(handle)));
    Effect.runFork(
      refreshFrame(handle.frame, { body, method: 'POST', src: action }).pipe(
        Effect.catchTag('ViewRequestError', (failure) => {
          return Effect.sync(() => {
            error = failure.message;
          });
        }),
        Effect.ensuring(finish),
      ),
      { signal },
    );
  };

  return () => {
    const item = handle.props.selected;
    const isGroup = item?.kind === 'bulk';
    const action = Option.getOrUndefined(Option.map(Option.fromNullishOr(item), deletionAction));
    syncVisibility(targetKey(item));
    return (
      <dialog
        aria-describedby="delete-description"
        aria-labelledby="delete-title"
        id="delete-dialog"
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
        <span aria-hidden="true" class="dialog-icon">
          −
        </span>
        <p class="eyebrow">MANAGE GENERATION</p>
        <h2 id="delete-title">{isGroup ? `Delete this ${item.count}-image group?` : 'Delete this generation?'}</h2>
        <p id="delete-description">{isGroup ? GROUP_DESCRIPTION : GENERATION_DESCRIPTION}</p>
        <p id="delete-error" role="alert">
          {error}
        </p>
        <form
          action={action}
          method="post"
          mix={on('submit', (event, signal) => {
            event.preventDefault();
            if (busy || item === null) {
              return;
            }
            submit(event.currentTarget, action, signal);
          })}
        >
          <input name="returnTo" type="hidden" value={handle.props.returnTo} />
          <div class="actions">
            <button
              class="button button-secondary"
              disabled={busy}
              id="cancel"
              mix={[
                ref((node) => {
                  cancel = node;
                }),
                on('click', close),
              ]}
              type="button"
            >
              {isGroup ? 'Keep group' : 'Keep generation'}
            </button>
            <button class="button button-danger" disabled={busy} id="confirm" type="submit">
              {isGroup ? 'Delete group' : 'Delete generation'}
            </button>
          </div>
        </form>
      </dialog>
    );
  };
};
