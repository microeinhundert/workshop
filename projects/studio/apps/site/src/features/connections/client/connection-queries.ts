import { Query } from '@effect/ui';
import { Duration } from 'effect';

import { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';

/**
 * Whether the signed-in user has saved a key. Connecting and disconnecting write the state they answer with into it.
 */
export class ConnectionStatus extends Query.Service<ConnectionStatus>()('@microeinhundert/studio-site/features/connections/client/connection-queries/ConnectionStatus', {
  error: CallFailureSchema,
  staleTime: Duration.infinity,
  success: ConnectionStateSchema,
}) {
  /**
   * The query answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return () => {
        return studioRpcClient.ConnectionStatus();
      };
    }),
  );
}
