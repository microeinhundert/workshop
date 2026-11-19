import { Effect, Equal, MutableRef, Option, Result } from 'effect';
import { Atom } from 'effect/reactivity';
import { type Handle, on, ref } from 'remix/component';

import { deletionChoices, deletionDescription, type DeletionTarget, deletionTitle, targetKey } from '@/features/generations/model/deletion-target';
import { callFailureMessage, GENERATION_KEYS, StudioClient } from '@/shared/rpc/studio-client';
import { useState } from '@/shared/ui/component-atoms';
import { action, type ComponentProgram, handler, mutate } from '@/shared/ui/component-effects';

/**
 * Props of the deletion dialog: the selected target, what to do once it is deleted, and how to close.
 */
interface DeleteDialogProps {
  readonly onClose: () => void;
  readonly onDeleted: (target: DeletionTarget) => ComponentProgram;
  readonly selected: Option.Option<DeletionTarget>;
}

/**
 * The dialog's progress: whether a deletion is in flight and why the last one failed.
 */
interface DeletionProgress {
  readonly busy: boolean;
  readonly error: string;
}

/**
 * The dialog's elements and the target it is open for, kept across renders.
 */
interface DialogElements {
  readonly cancel: Option.Option<HTMLButtonElement>;
  readonly dialog: Option.Option<HTMLDialogElement>;
  readonly shown: Option.Option<string>;
}

/**
 * What the dialog's render steps need.
 */
interface DialogView {
  readonly close: () => void;
  readonly confirm: () => void;
  readonly elements: MutableRef.MutableRef<DialogElements>;
  readonly progress: DeletionProgress;
}

/**
 * A dialog that is neither deleting nor showing a failure.
 */
const IDLE: DeletionProgress = { busy: false, error: '' };

/**
 * Deletes the target through the Studio RPCs, refreshing every query that shows generations.
 */
const deleteTarget = (target: DeletionTarget) => {
  const input = { payload: { draft_id: target.draft_id, request_id: target.request_id }, reactivityKeys: GENERATION_KEYS };

  if (target.kind === 'bulk') {
    return Effect.asVoid(mutate(StudioClient.mutation('DeleteGroup'), input));
  }

  return Effect.asVoid(mutate(StudioClient.mutation('DeleteGeneration'), input));
};

/**
 * Deletes the confirmed target and hands it on, or keeps the dialog open with the reason it failed.
 */
const confirmDeletion = Effect.fnUntraced(function* (handle: Handle<DeleteDialogProps>, progress: Atom.Writable<DeletionProgress>) {
  const target = handle.props.selected;

  if (Option.isNone(target)) {
    return;
  }

  yield* Atom.set(progress, { busy: true, error: '' });
  const outcome = yield* Effect.result(deleteTarget(target.value));

  if (Result.isFailure(outcome)) {
    yield* Atom.set(progress, { busy: false, error: callFailureMessage(outcome.failure) });

    return;
  }

  yield* Atom.set(progress, IDLE);
  yield* handle.props.onDeleted(target.value);
});

/**
 * Shows the modal for the newly selected target with focus on the keep button, or closes it.
 */
const showSelection = (elements: DialogElements) => {
  Option.map(elements.dialog, (dialog) => {
    if (Option.isNone(elements.shown)) {
      dialog.close();

      return;
    }

    dialog.showModal();
    Option.map(elements.cancel, (cancel) => {
      cancel.focus();
    });
  });
};

/**
 * Opens the modal for a newly selected target, or closes it once the selection was cleared. Both happen after
 * rendering, when the dialog element exists.
 */
const syncVisibility = (handle: Handle<DeleteDialogProps>, elements: MutableRef.MutableRef<DialogElements>) => {
  const shown = Option.map(handle.props.selected, targetKey);

  if (Equal.equals(shown, MutableRef.get(elements).shown)) {
    return;
  }

  handle.queueTask(() => {
    MutableRef.update(elements, (current) => {
      return { ...current, shown };
    });
    showSelection(MutableRef.get(elements));
  });
};

/**
 * Remembers the dialog element once it is rendered.
 */
const rememberDialog = (elements: MutableRef.MutableRef<DialogElements>) => {
  return ref<HTMLDialogElement>((dialog) => {
    MutableRef.update(elements, (current) => {
      return { ...current, dialog: Option.some(dialog) };
    });
  });
};

/**
 * Remembers the keep button once it is rendered, so the opened dialog can focus it.
 */
const rememberCancel = (elements: MutableRef.MutableRef<DialogElements>) => {
  return ref<HTMLButtonElement>((cancel) => {
    MutableRef.update(elements, (current) => {
      return { ...current, cancel: Option.some(cancel) };
    });
  });
};

/**
 * Closes the dialog through the component when the Escape key would close it behind the component's back.
 */
const escapeCloses = (close: () => void) => {
  return on<HTMLDialogElement>('cancel', (event) => {
    event.preventDefault();
    close();
  });
};

/**
 * The keep and delete buttons; both are disabled while a deletion is in flight.
 */
const dialogActions = (view: DialogView, target: DeletionTarget) => {
  const choices = deletionChoices(target);

  return (
    <div class="actions">
      <button class="button button-secondary" disabled={view.progress.busy} id="cancel" mix={[rememberCancel(view.elements), on('click', view.close)]} type="button">
        {choices.keep}
      </button>
      <button class="button button-danger" disabled={view.progress.busy} id="confirm" mix={on('click', view.confirm)} type="button">
        {choices.confirm}
      </button>
    </div>
  );
};

/**
 * The explanation, the failure of the last attempt and the choices for the selected target.
 */
const dialogContent = (view: DialogView, target: DeletionTarget) => {
  return (
    <>
      <span aria-hidden="true" class="dialog-icon">
        −
      </span>
      <p class="eyebrow">MANAGE GENERATION</p>
      <h2 id="delete-title">{deletionTitle(target)}</h2>
      <p id="delete-description">{deletionDescription(target)}</p>
      <p id="delete-error" role="alert">
        {view.progress.error}
      </p>
      {dialogActions(view, target)}
    </>
  );
};

/**
 * Gives a page the target its deletion dialog is open for: `open` selects a target, `close` clears the selection
 * from an event, and `clear` is the program that clears it once the target was deleted.
 */
export const useDeletionSelection = <Props,>(handle: Handle<Props>) => {
  const selected = useState(handle, Option.none<DeletionTarget>());

  const open = handler(handle, (target: DeletionTarget) => {
    return Atom.set(selected.atom, Option.some(target));
  });

  /**
   * Clears the selection.
   */
  const clear = () => {
    return Atom.set(selected.atom, Option.none());
  };

  return { clear, close: action(handle, clear), open, read: selected.read };
};

/**
 * Confirms and performs the deletion of a generation or group, keeping the dialog open with the error when the
 * request fails.
 */
export const DeleteDialog = (handle: Handle<DeleteDialogProps>) => {
  const progress = useState(handle, IDLE);
  const elements = MutableRef.make<DialogElements>({ cancel: Option.none(), dialog: Option.none(), shown: Option.none() });

  const confirm = action(handle, () => {
    return confirmDeletion(handle, progress.atom);
  });

  /**
   * Closes the dialog from the keep button or the Escape key, unless a deletion is still in flight.
   */
  const close = () => {
    if (!progress.read().busy) {
      handle.props.onClose();
    }
  };

  return () => {
    syncVisibility(handle, elements);
    const view = { close, confirm, elements, progress: progress.read() };

    return (
      <dialog aria-describedby="delete-description" aria-labelledby="delete-title" id="delete-dialog" mix={[rememberDialog(elements), escapeCloses(close)]}>
        {Option.match(handle.props.selected, {
          onNone: () => {
            return null;
          },
          onSome: (target) => {
            return dialogContent(view, target);
          },
        })}
      </dialog>
    );
  };
};
