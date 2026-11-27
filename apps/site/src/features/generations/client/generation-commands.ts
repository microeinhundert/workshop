import { Command } from '@effect/ui';

import { GenerationDeletionSchema, RepeatRequestSchema, SubmittedGenerationSummarySchema } from '#src/features/generations/model/generation-views.ts';
import { GroupAdditionRequestSchema, GroupDeletionSchema, GroupSubmissionSchema } from '#src/features/generations/model/group-views.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { GENERATIONS_TAG } from '#src/shared/rpc/client/query-tags.ts';
import { StudioRpcClient } from '#src/shared/rpc/client/studio-rpc-client.ts';

/**
 * What every generation command does to the cache once its run ends, however it ends: it refreshes every query that
 * shows generations, as the `generations` reactivity key does for the Remix pages.
 */
const invalidatesGenerations = () => {
  return [GENERATIONS_TAG];
};

/**
 * Deletes the generation its arguments address. The issuing component maps its answer and failure with
 * `Command.match`.
 */
export class DeleteGeneration extends Command.Service<DeleteGeneration>()('@studio/site/features/generations/client/generation-commands/DeleteGeneration', {
  args: GenerationRefSchema,
  error: CallFailureSchema,
  invalidates: invalidatesGenerations,
  mode: 'queue',
  success: GenerationDeletionSchema,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return (address) => {
        return client.DeleteGeneration(address);
      };
    }),
  );
}

/**
 * Deletes the group its arguments address with its members.
 */
export class DeleteGroup extends Command.Service<DeleteGroup>()('@studio/site/features/generations/client/generation-commands/DeleteGroup', {
  args: GenerationRefSchema,
  error: CallFailureSchema,
  invalidates: invalidatesGenerations,
  mode: 'queue',
  success: GroupDeletionSchema,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return (address) => {
        return client.DeleteGroup(address);
      };
    }),
  );
}

/**
 * Repeats a generation into its group under the repeat request ID of its arguments, which the issuing component mints
 * once per intent and reuses on every retry, so a retry never pays twice.
 */
export class RepeatGeneration extends Command.Service<RepeatGeneration>()('@studio/site/features/generations/client/generation-commands/RepeatGeneration', {
  args: RepeatRequestSchema,
  error: CallFailureSchema,
  invalidates: invalidatesGenerations,
  mode: 'queue',
  success: SubmittedGenerationSummarySchema,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return (request) => {
        return client.Repeat(request);
      };
    }),
  );
}

/**
 * Submits the next images of a request that adds images to a group; the issuing component issues it again with the
 * same request ID while images of the request remain to be submitted.
 */
export class AddToGroup extends Command.Service<AddToGroup>()('@studio/site/features/generations/client/generation-commands/AddToGroup', {
  args: GroupAdditionRequestSchema,
  error: CallFailureSchema,
  invalidates: invalidatesGenerations,
  mode: 'queue',
  success: GroupSubmissionSchema,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return (addition) => {
        return client.AddToGroup(addition);
      };
    }),
  );
}
