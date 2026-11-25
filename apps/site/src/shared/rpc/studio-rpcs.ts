import { Schema } from 'effect';
import { Rpc, RpcGroup } from 'effect/rpc';

import { ConnectionRequestSchema } from '#src/features/connections/model/connection-request.ts';
import { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { GenerationDeletionSchema, PollOutcomeSchema, RepeatRequestSchema, SubmittedGenerationSummarySchema } from '#src/features/generations/model/generation-views.ts';
import { GroupAdditionRequestSchema, GroupDeletionSchema, GroupStateSchema, GroupSubmissionSchema } from '#src/features/generations/model/group-views.ts';
import { ListingStartSchema } from '#src/features/generations/model/listing-start.ts';
import { ListingPageSchema } from '#src/features/generations/model/listing-views.ts';
import { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { StudioFailureSchema } from '#src/shared/model/studio-failures.ts';

/**
 * Path of the Worker endpoint that answers the calls; the browser client posts to it with a trailing slash.
 */
export const STUDIO_RPC_PATH = '/rpc';

/**
 * How a defect of a call travels to the browser: its name and message, without a stack and without the error it
 * wraps. The pages show every defect as the same unexpected-failure notice.
 */
export const RPC_DEFECT = Schema.Defect({
  excludeCause: true,
});

/**
 * One page of the favorites, newest favorite first, from the cursor of its payload or from the newest favorite when
 * the payload has none.
 */
export const ListFavorites = Rpc.make('ListFavorites', {
  defect: RPC_DEFECT,
  error: StudioFailureSchema,
  payload: ListingStartSchema,
  success: ListingPageSchema,
});

/**
 * One page of every live image, group members included and group records left out, newest first, from the cursor of
 * its payload or from the newest image when the payload has none.
 */
export const ListImages = Rpc.make('ListImages', {
  defect: RPC_DEFECT,
  error: StudioFailureSchema,
  payload: ListingStartSchema,
  success: ListingPageSchema,
});

/**
 * One page of the groups, newest first, from the cursor of its payload or from the newest group when the payload has
 * none.
 */
export const ListGroups = Rpc.make('ListGroups', {
  defect: RPC_DEFECT,
  error: StudioFailureSchema,
  payload: ListingStartSchema,
  success: ListingPageSchema,
});

/**
 * Marks a generation a favorite.
 */
export const Favorite = Rpc.make('Favorite', {
  defect: RPC_DEFECT,
  error: StudioFailureSchema,
  payload: GenerationRefSchema,
  success: FavoriteStateSchema,
});

/**
 * Unmarks a favorite.
 */
export const Unfavorite = Rpc.make('Unfavorite', {
  defect: RPC_DEFECT,
  error: StudioFailureSchema,
  payload: GenerationRefSchema,
  success: FavoriteStateSchema,
});

/**
 * The saved state of a generation group.
 */
export const GroupStatus = Rpc.make('GroupStatus', {
  defect: RPC_DEFECT,
  error: StudioFailureSchema,
  payload: GenerationRefSchema,
  success: GroupStateSchema,
});

/**
 * Repeats a generation into its group under the payload's repeat request ID; calling again with the same ID answers
 * the same repeat without paying again.
 */
export const Repeat = Rpc.make('Repeat', {
  defect: RPC_DEFECT,
  error: StudioFailureSchema,
  payload: RepeatRequestSchema,
  success: SubmittedGenerationSummarySchema,
});

/**
 * Submits the next images of a request that adds images to a group; the page calls it again with the same request ID
 * while images of the request remain to be submitted.
 */
export const AddToGroup = Rpc.make('AddToGroup', {
  defect: RPC_DEFECT,
  error: StudioFailureSchema,
  payload: GroupAdditionRequestSchema,
  success: GroupSubmissionSchema,
});

/**
 * The details of a finished generation its result page shows.
 */
export const ResultInfo = Rpc.make('ResultInfo', {
  defect: RPC_DEFECT,
  error: StudioFailureSchema,
  payload: GenerationRefSchema,
  success: ResultInfoSchema,
});

/**
 * Removes the signed-in user's saved key.
 */
export const Disconnect = Rpc.make('Disconnect', {
  defect: RPC_DEFECT,
  error: StudioFailureSchema,
  success: ConnectionStateSchema,
});

/**
 * The calls Studio pages make to the Worker, each answered for the signed-in user. Successes are the view
 * schemas the pages render; failures are Studio's tagged errors.
 */
export class StudioRpcs extends RpcGroup.make(
  ListFavorites,
  ListImages,
  ListGroups,
  GroupStatus,
  Rpc.make('GroupProgress', {
    defect: RPC_DEFECT,
    error: StudioFailureSchema,
    payload: GenerationRefSchema,
    stream: true,
    success: GroupStateSchema,
  }),
  ResultInfo,
  Rpc.make('GenerationProgress', {
    defect: RPC_DEFECT,
    error: StudioFailureSchema,
    payload: GenerationRefSchema,
    stream: true,
    success: PollOutcomeSchema,
  }),
  Repeat,
  AddToGroup,
  Rpc.make('DeleteGeneration', {
    defect: RPC_DEFECT,
    error: StudioFailureSchema,
    payload: GenerationRefSchema,
    success: GenerationDeletionSchema,
  }),
  Rpc.make('DeleteGroup', {
    defect: RPC_DEFECT,
    error: StudioFailureSchema,
    payload: GenerationRefSchema,
    success: GroupDeletionSchema,
  }),
  Favorite,
  Unfavorite,
  Rpc.make('Connect', {
    defect: RPC_DEFECT,
    error: StudioFailureSchema,
    payload: ConnectionRequestSchema,
    success: ConnectionStateSchema,
  }),
  Disconnect,
) {}
