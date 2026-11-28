import { Component } from '@effect/ui';
import { Effect } from 'effect';

import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import { ConnectionPageNoDeps, SetConnection } from '#src/features/connections/ui/connection/connection.ts';
import type { OperationError } from '#src/shared/model/studio-failures.ts';

/**
 * The connection page with its status query answered by the given fetch and its changes saved by the fixture Worker.
 */
export const pageWithStatus = (fetch: Effect.Effect<typeof ConnectionStatus.success.Type, OperationError>) => {
  return ConnectionPageNoDeps.pipe(
    Component.provide([
      ConnectionStatus.toLayer(
        Effect.succeed(() => {
          return fetch;
        }),
      ),
      SetConnection.layer,
    ]),
  );
};
