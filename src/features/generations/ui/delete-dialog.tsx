import { Effect, Equal, Option, Predicate } from 'effect';
import { type Handle, on, ref } from 'remix/component';

import { refreshFrame, updateView } from '@/shared/ui/effects';
import { studioRoutes } from '@/shared/ui/routes';

/**
 * The generation or group a deletion is confirmed for; groups carry `kind: 'bulk'` and their size.
 */
export interface DeletionTarget {
  count?: number;
  draft_id: string;
  kind?: string;
  request_id: string;
}

/**
 * Props of the deletion dialog: the selected target, where to return after deleting, and how to close.
 */
interface DeleteDialogProps {
  onClose: () => void;
  returnTo: string;
  selected: DeletionTarget | null;
}

/**
 * Mutable dialog state shared by the event handlers across renders.
 */
interface DialogState {
  busy: boolean;
  cancel: HTMLButtonElement | undefined;
  dialog: HTMLDialogElement | undefined;
  error: string;
  shown: Option.Option<string>;
}

/**
 * What the dialog's render helpers need: the component handle, its state and the close handler.
 */
interface DialogView {
  close: () => void;
  handle: Handle<DeleteDialogProps>;
  state: DialogState;
}

/**
 * Everything needed to post one confirmed deletion.
 */
interface DeletionSubmit {
  action: string | undefined;
  form: HTMLFormElement;
  handle: Handle<DeleteDialogProps>;
  signal: AbortSignal;
  state: DialogState;
}

/**
 * Explains what deleting a group removes and what it leaves alone.
 */
const GROUP_DESCRIPTION = 'This permanently removes every saved image in this group and prevents queued items from being submitted. Drafts and references stay. Running BFL jobs are not cancelled or refunded.';

/**
 * Explains what deleting a single generation removes and what it leaves alone.
 */
const GENERATION_DESCRIPTION = 'This permanently removes its saved image and history entry. Drafts and reference photos stay. This does not cancel a BFL job or refund its charge.';

/**
 * Identifies the selected target, so the dialog reopens only when a different target is chosen.
 */
const targetKey = (target: DeletionTarget | null) => {
  return Option.map(Option.fromNullOr(target), (selected) => {
    return `${selected.draft_id}/${selected.request_id}`;
  });
};

/**
 * The form action that deletes the target, which differs for groups and single generations.
 */
const deletionAction = (target: DeletionTarget) => {
  const route = target.kind === 'bulk' ? studioRoutes.deleteGroup : studioRoutes.deleteGeneration;

  return route.href({ draftId: target.draft_id, requestId: target.request_id });
};

/**
 * The dialog heading, naming the group size when a group is being deleted.
 */
const dialogTitle = (target: DeletionTarget | null) => {
  if (target?.kind !== 'bulk') {
    return 'Delete this generation?';
  }

  return `Delete this ${target.count}-image group?`;
};

/**
 * Closes the dialog and tells the parent, unless a deletion is still in flight.
 */
const closeDialog = (handle: Handle<DeleteDialogProps>, state: DialogState) => {
  if (state.busy) {
    return;
  }

  state.dialog?.close();
  state.shown = Option.none();
  handle.props.onClose();
};

/**
 * Opens the modal for a newly selected target, or closes it once the selection was cleared. Both happen
 * after rendering, when the dialog element exists.
 */
const syncVisibility = (handle: Handle<DeleteDialogProps>, state: DialogState) => {
  const key = targetKey(handle.props.selected);

  if (Option.isSome(key) && !Equal.equals(key, state.shown)) {
    handle.queueTask(() => {
      state.shown = key;
      state.error = '';
      state.dialog?.showModal();
      state.cancel?.focus();
    });
  }

  if (Option.isNone(key) && Option.isSome(state.shown)) {
    handle.queueTask(() => {
      state.dialog?.close();
      state.shown = Option.none();
    });
  }
};

/**
 * Posts the deletion and refreshes the page frame, showing any request error inside the dialog.
 */
const submitDeletion = ({ action, form, handle, signal, state }: DeletionSubmit) => {
  state.busy = true;
  state.error = '';
  const body = new FormData(form);
  void handle.update();

  const finish = Effect.sync(() => {
    state.busy = false;
  }).pipe(Effect.andThen(updateView(handle)));

  Effect.runFork(
    refreshFrame(handle.frame, { body, method: 'POST', src: action }).pipe(
      Effect.catchTag('ViewRequestError', (failure) => {
        return Effect.sync(() => {
          state.error = failure.message;
        });
      }),
      Effect.ensuring(finish),
    ),
    { signal },
  );
};

/**
 * The keep and delete buttons; both are disabled while a deletion is in flight.
 */
const dialogActions = ({ close, handle, state }: DialogView) => {
  const isGroup = handle.props.selected?.kind === 'bulk';

  return (
    <div class="actions">
      <button
        class="button button-secondary"
        disabled={state.busy}
        id="cancel"
        mix={[
          ref((node) => {
            state.cancel = node;
          }),
          on('click', close),
        ]}
        type="button"
      >
        {isGroup ? 'Keep group' : 'Keep generation'}
      </button>
      <button class="button button-danger" disabled={state.busy} id="confirm" type="submit">
        {isGroup ? 'Delete group' : 'Delete generation'}
      </button>
    </div>
  );
};

/**
 * The confirmation form, which posts to the target's delete route and works without JavaScript too.
 */
const deletionForm = (view: DialogView) => {
  const { handle, state } = view;
  const item = handle.props.selected;
  const action = Option.getOrUndefined(Option.map(Option.fromNullishOr(item), deletionAction));

  return (
    <form
      action={action}
      method="post"
      mix={on('submit', (event, signal) => {
        event.preventDefault();

        if (state.busy || Predicate.isNull(item)) {
          return;
        }

        submitDeletion({ action, form: event.currentTarget, handle, signal, state });
      })}
    >
      <input name="returnTo" type="hidden" value={handle.props.returnTo} />
      {dialogActions(view)}
    </form>
  );
};

/**
 * Keeps a reference to the dialog element and closes it on the Escape key.
 */
const dialogMixins = ({ close, state }: DialogView) => {
  return [
    ref<HTMLDialogElement>((node) => {
      state.dialog = node;
    }),
    on<HTMLDialogElement>('cancel', (event) => {
      event.preventDefault();
      close();
    }),
  ];
};

/**
 * The modal dialog with its explanation, error message and confirmation form.
 */
const dialogView = (view: DialogView) => {
  const { handle, state } = view;
  const item = handle.props.selected;

  return (
    <dialog aria-describedby="delete-description" aria-labelledby="delete-title" id="delete-dialog" mix={dialogMixins(view)}>
      <span aria-hidden="true" class="dialog-icon">
        −
      </span>
      <p class="eyebrow">MANAGE GENERATION</p>
      <h2 id="delete-title">{dialogTitle(item)}</h2>
      <p id="delete-description">{item?.kind === 'bulk' ? GROUP_DESCRIPTION : GENERATION_DESCRIPTION}</p>
      <p id="delete-error" role="alert">
        {state.error}
      </p>
      {deletionForm(view)}
    </dialog>
  );
};

/**
 * Confirms and performs the deletion of a generation or group, keeping the dialog open with the error
 * when the request fails.
 */
export const DeleteDialog = (handle: Handle<DeleteDialogProps>) => {
  const state: DialogState = { busy: false, cancel: undefined, dialog: undefined, error: '', shown: Option.none() };

  /**
   * Closes the dialog from the cancel button or the Escape key.
   */
  const close = () => {
    closeDialog(handle, state);
  };

  return () => {
    syncVisibility(handle, state);

    return dialogView({ close, handle, state });
  };
};
