import { Query } from '@effect/ui';
import { Duration } from 'effect';

import { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';
import { StudioRpcClient } from '#src/shared/rpc/client/studio-rpc-client.ts';

/**
 * Whether the signed-in user has saved a key. Connecting and disconnecting write the state they answer with into it.
 */
export class ConnectionStatus extends Query.Service<ConnectionStatus>()('@studio/site/features/connections/client/connection-queries/ConnectionStatus', {
  error: CallFailureSchema,
  staleTime: Duration.infinity,
  success: ConnectionStateSchema,
}) {
  /**
   * The query answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return () => {
        return client.ConnectionStatus();
      };
    }),
  );
}
