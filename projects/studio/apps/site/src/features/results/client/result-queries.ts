import { Query } from '@effect/ui';
import { Duration } from 'effect';

import { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { FAVORITES_TAG } from '#src/shared/client/rpc/query-tags.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * The details of the finished generation its arguments address. A finished result changes only in its favorite mark, so
 * only a command that marks or unmarks a favorite invalidates it.
 */
export class ResultInfo extends Query.Service<ResultInfo>()('@microeinhundert/studio-site/features/results/client/result-queries/ResultInfo', {
  args: GenerationRefSchema,
  error: CallFailureSchema,
  staleTime: Duration.infinity,
  success: ResultInfoSchema,
  tags: [FAVORITES_TAG],
}) {
  /**
   * The query answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return (address) => {
        return studioRpcClient.ResultInfo(address);
      };
    }),
  );
}
