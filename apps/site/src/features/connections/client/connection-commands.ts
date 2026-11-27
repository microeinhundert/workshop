import { Command } from '@effect/ui';
import { Redacted, Schema } from 'effect';

import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';
import { StudioRpcClient } from '#src/shared/rpc/client/studio-rpc-client.ts';

/**
 * Saves the connection its arguments choose for the signed-in user: the key they carry, or no saved key when they
 * carry none. The key is redacted in its arguments, so the message log never records it. Runs queue in the order
 * they were chosen, so the last choice is the one saved.
 *
 * The Worker verifies a key before it saves it, so the page shows the new state only once the Worker answers: the
 * answer is written into the connection status, which is therefore not fetched again. The issuing component maps its
 * answer and failure with `Command.match`.
 */
export class SetConnection extends Command.Service<SetConnection>()('@studio/site/features/connections/client/connection-commands/SetConnection', {
  args: {
    key: Schema.optionalKey(Schema.Redacted(Schema.String)),
  },
  error: CallFailureSchema,
  invalidates: () => {
    return [ConnectionStatus];
  },
  mode: 'queue',
  success: ConnectionStateSchema,
  writes: (state) => {
    return [ConnectionStatus.set({}, state)];
  },
}) {
  /**
   * The command answered by the Studio RPC client: it connects the key the choice carries and disconnects otherwise.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return ({ key }) => {
        if (key === undefined) {
          return client.Disconnect();
        }

        return client.Connect({
          key: Redacted.value(key),
        });
      };
    }),
  );
}
