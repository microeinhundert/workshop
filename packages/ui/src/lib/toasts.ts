import { createToastManager } from '@remix-run/ui/toast';
import { Function, MutableRef, Option } from 'effect';
import type { Handle } from 'remix/component';

/**
 * What a toast reports: that something failed, or that work is under way.
 */
export type ToastTone = 'failure' | 'progress';

/**
 * A message a toast shows, with its tone.
 */
export interface ToastMessage {
  readonly message: string;
  readonly tone: ToastTone;
}

/**
 * The toast a component keeps in step with its state: the identity the manager gave it while it is open, and the
 * message it last showed, which stays recorded after the person dismissed it.
 */
interface SyncedToast {
  readonly id: Option.Option<string>;
  readonly message: Option.Option<string>;
}

/**
 * The toasts of the page, newest first, which the page's toast stack draws at the top of the screen.
 */
export const studioToasts = createToastManager<ToastTone>();

/**
 * Closes a component's toast, if it is open, and forgets its message.
 */
const closeSynced = (synced: MutableRef.MutableRef<SyncedToast>) => {
  Option.match(MutableRef.get(synced).id, {
    onNone: Function.constVoid,
    onSome: (id) => {
      studioToasts.close(id);
    },
  });
  MutableRef.set(synced, {
    id: Option.none(),
    message: Option.none(),
  });
};

/**
 * Shows a component's toast with the message, in place of what it showed before, unless it already showed that
 * message; a toast the person dismissed stays closed until its message changes.
 */
const showSynced = (synced: MutableRef.MutableRef<SyncedToast>, shown: ToastMessage) => {
  const { id, message } = MutableRef.get(synced);

  if (Option.contains(message, shown.message)) {
    return;
  }

  MutableRef.set(synced, {
    id: Option.some(
      studioToasts.add({
        data: shown.tone,
        title: shown.message,
        ...Option.match(id, {
          onNone: () => {
            return {};
          },
          onSome: (open) => {
            return {
              id: open,
            };
          },
        }),
      }),
    ),
    message: Option.some(shown.message),
  });
};

/**
 * Keeps one toast in step with a component's state for as long as the component lives: the returned function, called
 * on each render, shows the message after the render when it changed and closes the toast when there is none. The
 * toast closes with the component, and a task that runs after the component or its render was torn down shows
 * nothing.
 */
export const syncedToast = (handle: Pick<Handle<unknown>, 'queueTask' | 'signal'>) => {
  const synced = MutableRef.make<SyncedToast>({
    id: Option.none(),
    message: Option.none(),
  });

  handle.signal.addEventListener('abort', () => {
    closeSynced(synced);
  });

  return (shown: Option.Option<ToastMessage>) => {
    handle.queueTask((signal) => {
      if (signal.aborted || handle.signal.aborted) {
        return;
      }

      Option.match(shown, {
        onNone: () => {
          closeSynced(synced);
        },
        onSome: (message) => {
          showSynced(synced, message);
        },
      });
    });
  };
};

/**
 * Remix's toast parts, under the Studio's names: the context that renders the open toasts, the region they stand in,
 * the scope of one toast, the toast itself, its message and the button that dismisses it.
 */
export { Context as ToastContext, close as toastDismiss, item as toastItem, title as toastMessage, root as toastRegion, ItemContext as ToastScope } from '@remix-run/ui/toast';
