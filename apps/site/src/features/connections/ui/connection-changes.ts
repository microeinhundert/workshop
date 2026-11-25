import { type ComponentHandle, useState } from '@studio/ui/lib/component-atoms.ts';
import { Effect, Option, Schema } from 'effect';
import { Atom } from 'effect/reactivity';

import { ConnectionFormSchema } from '#src/features/connections/model/connection-request.ts';
import type { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import { CONNECTED_NOTICE, type ConnectionNotice, connectionView, INVALID_KEY_NOTICE, REMOVED_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { StudioClient } from '#src/shared/rpc/client/studio-client.ts';
import { type StudioMutation, useStudioMutation } from '#src/shared/ui/studio-mutation.ts';

/**
 * Decodes the key the connection form submitted.
 */
const decodeKeyForm = Schema.decodeUnknownEffect(ConnectionFormSchema);

/**
 * The continuation of a successful connection change: the page shows whether a key is now saved, with the change's
 * confirmation.
 */
const confirmed = (notice: Atom.Writable<ConnectionNotice>, confirmation: string) => {
  return (state: typeof ConnectionStateSchema.Type) => {
    return Atom.set(notice, {
      connected: state.connected,
      failed: false,
      message: confirmation,
    });
  };
};

/**
 * Verifies and saves the key the form submitted; a key that is not even well-formed is rejected on the page.
 */
const connectKey = Effect.fnUntraced(function* (change: StudioMutation, notice: Atom.Writable<ConnectionNotice>, data: FormData) {
  const form = yield* Effect.option(decodeKeyForm(data));

  if (Option.isNone(form)) {
    return yield* change.reject(INVALID_KEY_NOTICE);
  }

  return yield* change.run(
    StudioClient.mutation('Connect'),
    {
      payload: form.value,
    },
    confirmed(notice, CONNECTED_NOTICE),
  );
});

/**
 * Removes the saved key.
 */
const disconnectKey = (change: StudioMutation, notice: Atom.Writable<ConnectionNotice>) => {
  return change.run(
    StudioClient.mutation('Disconnect'),
    {
      payload: undefined,
    },
    confirmed(notice, REMOVED_NOTICE),
  );
};

/**
 * Gives the connection page its connection changes, starting from the notice the server rendered: `connect` and
 * `disconnect` are the programs of its two forms, and `view` reads what the page shows.
 */
export const useConnectionChanges = <Props>(handle: ComponentHandle<Props>, initial: ConnectionNotice) => {
  const notice = useState(handle, initial);
  const change = useStudioMutation(handle);

  /**
   * Connects the key the form submitted.
   */
  const connect = (data: FormData) => {
    return connectKey(change, notice.atom, data);
  };

  /**
   * What the page shows: its latest notice, overlaid by the progress of its change.
   */
  const view = () => {
    return connectionView(notice.read(), change.read());
  };

  return {
    connect,
    disconnect: disconnectKey(change, notice.atom),
    view,
  };
};
