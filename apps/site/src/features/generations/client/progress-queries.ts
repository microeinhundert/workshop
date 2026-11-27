import { Query } from '@effect/ui';

import { PollOutcomeSchema } from '#src/features/generations/model/generation-views.ts';
import { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { GENERATIONS_TAG } from '#src/shared/rpc/client/query-tags.ts';
import { StudioRpcClient } from '#src/shared/rpc/client/studio-rpc-client.ts';

/**
 * The live state of the group its arguments address, following each poll until the group settles. A server render
 * ships the first state; the browser opens the stream once hydration's fetch-free window closes. A command that
 * changes generations reopens it, as the `generations` reactivity key does for the Remix pages.
 */
export class GroupProgress extends Query.StreamService<GroupProgress>()('@studio/site/features/generations/client/progress-queries/GroupProgress', {
  args: GenerationRefSchema,
  error: CallFailureSchema,
  success: GroupStateSchema,
  tags: [GENERATIONS_TAG],
}) {
  /**
   * The stream answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return (address) => {
        return client.GroupProgress(address);
      };
    }),
  );
}

/**
 * The live progress of the generation its arguments address: the outcome of each poll, until the generation settles.
 */
export class GenerationProgress extends Query.StreamService<GenerationProgress>()('@studio/site/features/generations/client/progress-queries/GenerationProgress', {
  args: GenerationRefSchema,
  error: CallFailureSchema,
  success: PollOutcomeSchema,
}) {
  /**
   * The stream answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return (address) => {
        return client.GenerationProgress(address);
      };
    }),
  );
}
