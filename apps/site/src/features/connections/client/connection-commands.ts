import { Command } from '@effect/ui';
import { Redacted, Schema } from 'effect';

import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';
import { StudioRpcClient } from '#src/shared/rpc/client/studio-rpc-client.ts';

/**
 * What a connection command makes stale: the connection status. Its own write covers it, so the status is not
 * fetched again.
 */
const invalidatesConnection = () => {
  return [ConnectionStatus];
};

/**
 * Writes the connection state a command answered with into the connection status, so the page shows it without
 * asking again.
 */
const writesConnection = (state: typeof ConnectionStateSchema.Type) => {
  return [ConnectionStatus.set({}, state)];
};

/**
 * Saves the key of its arguments for the signed-in user. The key is redacted in its arguments, so the message log never
 * records it. The issuing component maps its answer and failure with `Command.match`.
 */
export class Connect extends Command.Service<Connect>()('@studio/site/features/connections/client/connection-commands/Connect', {
  args: {
    key: Schema.Redacted(Schema.String),
  },
  error: CallFailureSchema,
  invalidates: invalidatesConnection,
  mode: 'queue',
  success: ConnectionStateSchema,
  writes: writesConnection,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return ({ key }) => {
        return client.Connect({
          key: Redacted.value(key),
        });
      };
    }),
  );
}

/**
 * Removes the signed-in user's saved key.
 */
export class Disconnect extends Command.Service<Disconnect>()('@studio/site/features/connections/client/connection-commands/Disconnect', {
  error: CallFailureSchema,
  invalidates: invalidatesConnection,
  mode: 'queue',
  success: ConnectionStateSchema,
  writes: writesConnection,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return () => {
        return client.Disconnect();
      };
    }),
  );
}
