import { Query } from '@effect/ui';
import { Duration } from 'effect';

import { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { SAVED_GENERATION_TAGS } from '#src/shared/client/rpc/query-tags.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * The saved state of the group its arguments address, with its members' favorite marks.
 */
export class GroupStatus extends Query.Service<GroupStatus>()('@microeinhundert/studio-site/features/generations/client/group-queries/GroupStatus', {
  args: GenerationRefSchema,
  error: CallFailureSchema,
  staleTime: Duration.infinity,
  success: GroupStateSchema,
  tags: SAVED_GENERATION_TAGS,
}) {
  /**
   * The query answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return (address) => {
        return studioRpcClient.GroupStatus(address);
      };
    }),
  );
}
