import { Query } from '@effect/ui';

import { PollOutcomeSchema } from '#src/features/generations/model/generation-views.ts';
import { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { GENERATIONS_TAG, USER_DATA_TAG } from '#src/shared/client/rpc/query-tags.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * The live state of the group its arguments address, following each poll until the group settles. A server render
 * ships the first state; the browser opens the stream once hydration's fetch-free window closes. A command that
 * changes generations invalidates its `GENERATIONS_TAG`, which reopens it.
 */
export class GroupProgress extends Query.StreamService<GroupProgress>()('@microeinhundert/studio-site/features/generations/client/progress-queries/GroupProgress', {
  args: GenerationRefSchema,
  error: CallFailureSchema,
  success: GroupStateSchema,
  tags: [GENERATIONS_TAG],
}) {
  /**
   * The stream answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return (address) => {
        return studioRpcClient.GroupProgress(address);
      };
    }),
  );
}

/**
 * The live progress of the generation its arguments address: the outcome of each poll, until the generation settles.
 * Only erasing all the user's data invalidates it (`USER_DATA_TAG`).
 */
export class GenerationProgress extends Query.StreamService<GenerationProgress>()('@microeinhundert/studio-site/features/generations/client/progress-queries/GenerationProgress', {
  args: GenerationRefSchema,
  error: CallFailureSchema,
  success: PollOutcomeSchema,
  tags: [USER_DATA_TAG],
}) {
  /**
   * The stream answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return (address) => {
        return studioRpcClient.GenerationProgress(address);
      };
    }),
  );
}
