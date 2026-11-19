import { Effect, Option, Result, Schema } from 'effect';
import { Atom, type AtomRegistry } from 'effect/reactivity';

import { changeFailed, changeStarted, changeSucceeded, CONNECTED_NOTICE, type ConnectionView, keyRejected, REMOVED_NOTICE } from '@/features/connections/model/connection-display';
import type { ConnectionStateSchema } from '@/shared/model/view-models';
import { callFailureMessage, type StreamFailure, StudioClient } from '@/shared/rpc/studio-client';
import { ConnectionFormSchema } from '@/shared/rpc/studio-rpcs';
import { mutate } from '@/shared/ui/component-programs';

/**
 * Decodes the key the connection form submitted.
 */
const decodeKeyForm = Schema.decodeUnknownEffect(ConnectionFormSchema);

/**
 * Runs a connection change: the page is busy while it runs, then shows whether a key is saved and the confirmation,
 * or keeps its state and shows why the change failed.
 */
const changeConnection = Effect.fnUntraced(function* (view: Atom.Writable<ConnectionView>, change: Effect.Effect<typeof ConnectionStateSchema.Type, StreamFailure, AtomRegistry.AtomRegistry>, confirmation: string) {
  yield* Atom.update(view, changeStarted);
  const outcome = yield* Effect.result(change);

  yield* Atom.update(view, (current) => {
    return Result.match(outcome, {
      onFailure: (failure) => {
        return changeFailed(current, callFailureMessage(failure));
      },
      onSuccess: (state) => {
        return changeSucceeded(state.connected, confirmation);
      },
    });
  });
});

/**
 * Verifies and saves the key the form submitted; a key that is not even well-formed is rejected on the page.
 */
export const connectKey = Effect.fnUntraced(function* (view: Atom.Writable<ConnectionView>, data: FormData) {
  const form = yield* Effect.option(decodeKeyForm(data));

  if (Option.isNone(form)) {
    return yield* Atom.update(view, keyRejected);
  }

  return yield* changeConnection(view, mutate(StudioClient.mutation('Connect'), { payload: form.value }), CONNECTED_NOTICE);
});

/**
 * Removes the saved key.
 */
export const disconnectKey = (view: Atom.Writable<ConnectionView>) => {
  return changeConnection(view, mutate(StudioClient.mutation('Disconnect'), { payload: undefined }), REMOVED_NOTICE);
};
