import { SnapshotDetailSchema } from '@studio/image-search/shared/model/snapshot-detail.ts';
import { SnapshotPageSchema, SnapshotSearchStartSchema } from '@studio/image-search/shared/model/snapshot-page.ts';
import { Schema } from 'effect';
import { Rpc, RpcGroup } from 'effect/rpc';

import { ConnectionRequestSchema } from '#src/features/connections/model/connection-request.ts';
import { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { GenerationDeletionSchema, PollOutcomeSchema, RepeatRequestSchema, SubmittedGenerationSummarySchema } from '#src/features/generations/model/generation-views.ts';
import { GroupAdditionRequestSchema, GroupDeletionSchema, GroupStateSchema, GroupSubmissionSchema } from '#src/features/generations/model/group-views.ts';
import { ListingPageSchema } from '#src/features/generations/model/listing-views.ts';
import { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { SnapshotAssessmentSchema, SnapshotChoiceRequestSchema, SnapshotFavoriteRequestSchema, SnapshotFavoriteSchema, SnapshotFavoritesSchema, SnapshotPreferencesSchema, SnapshotRejectionsSchema } from '#src/features/snapshots/model/snapshot-choices.ts';
import { SnapshotDetailRequestSchema } from '#src/features/snapshots/model/snapshot-detail-request.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { ListingStartSchema } from '#src/shared/model/listing-start.ts';
import { StudioFailureSchema } from '#src/shared/model/studio-failures.ts';

/**
 * How a defect of a call travels to the browser: its name and message, without a stack and without the error it
 * wraps. The pages show every defect as the same unexpected-failure notice.
 */
export const RPC_DEFECT = Schema.Defect({
  excludeCause: true,
});

/**
 * How every Studio RPC fails: with a Studio failure, and with its defects sent through `RPC_DEFECT`. Every call spreads
 * these options, and the contract's tests reject a call that fails any other way.
 */
const STUDIO_FAILURES = {
  defect: RPC_DEFECT,
  error: StudioFailureSchema,
};

/**
 * One page of the favorites, newest favorite first, from the cursor of its payload or from the newest favorite when
 * the payload has none.
 */
export const ListFavorites = Rpc.make('ListFavorites', {
  ...STUDIO_FAILURES,
  payload: ListingStartSchema,
  success: ListingPageSchema,
});

/**
 * One page of every live image, group members included and group records left out, newest first, from the cursor of
 * its payload or from the newest image when the payload has none.
 */
export const ListImages = Rpc.make('ListImages', {
  ...STUDIO_FAILURES,
  payload: ListingStartSchema,
  success: ListingPageSchema,
});

/**
 * One page of the groups, newest first, from the cursor of its payload or from the newest group when the payload has
 * none.
 */
export const ListGroups = Rpc.make('ListGroups', {
  ...STUDIO_FAILURES,
  payload: ListingStartSchema,
  success: ListingPageSchema,
});

/**
 * The saved state of a generation group.
 */
export const GroupStatus = Rpc.make('GroupStatus', {
  ...STUDIO_FAILURES,
  payload: GenerationRefSchema,
  success: GroupStateSchema,
});

/**
 * The live state of a generation group: the latest state of each poll, streamed until the group settles.
 */
export const GroupProgress = Rpc.make('GroupProgress', {
  ...STUDIO_FAILURES,
  payload: GenerationRefSchema,
  stream: true,
  success: GroupStateSchema,
});

/**
 * The details of a finished generation its result page shows.
 */
export const ResultInfo = Rpc.make('ResultInfo', {
  ...STUDIO_FAILURES,
  payload: GenerationRefSchema,
  success: ResultInfoSchema,
});

/**
 * The live progress of one generation: the outcome of each poll, streamed until the generation settles.
 */
export const GenerationProgress = Rpc.make('GenerationProgress', {
  ...STUDIO_FAILURES,
  payload: GenerationRefSchema,
  stream: true,
  success: PollOutcomeSchema,
});

/**
 * Repeats a generation into its group under the payload's repeat request ID; calling again with the same ID answers
 * the same repeat without paying again.
 */
export const Repeat = Rpc.make('Repeat', {
  ...STUDIO_FAILURES,
  payload: RepeatRequestSchema,
  success: SubmittedGenerationSummarySchema,
});

/**
 * Submits the next images of a request that adds images to a group; the page calls it again with the same request ID
 * while images of the request remain to be submitted.
 */
export const AddToGroup = Rpc.make('AddToGroup', {
  ...STUDIO_FAILURES,
  payload: GroupAdditionRequestSchema,
  success: GroupSubmissionSchema,
});

/**
 * Deletes one generation.
 */
export const DeleteGeneration = Rpc.make('DeleteGeneration', {
  ...STUDIO_FAILURES,
  payload: GenerationRefSchema,
  success: GenerationDeletionSchema,
});

/**
 * Deletes a generation group with its members.
 */
export const DeleteGroup = Rpc.make('DeleteGroup', {
  ...STUDIO_FAILURES,
  payload: GenerationRefSchema,
  success: GroupDeletionSchema,
});

/**
 * Marks a generation a favorite.
 */
export const Favorite = Rpc.make('Favorite', {
  ...STUDIO_FAILURES,
  payload: GenerationRefSchema,
  success: FavoriteStateSchema,
});

/**
 * Unmarks a favorite.
 */
export const Unfavorite = Rpc.make('Unfavorite', {
  ...STUDIO_FAILURES,
  payload: GenerationRefSchema,
  success: FavoriteStateSchema,
});

/**
 * Whether the signed-in user has saved a key, as the connection page shows it.
 */
export const ConnectionStatus = Rpc.make('ConnectionStatus', {
  ...STUDIO_FAILURES,
  success: ConnectionStateSchema,
});

/**
 * Saves the signed-in user's key.
 */
export const Connect = Rpc.make('Connect', {
  ...STUDIO_FAILURES,
  payload: ConnectionRequestSchema,
  success: ConnectionStateSchema,
});

/**
 * Removes the signed-in user's saved key.
 */
export const Disconnect = Rpc.make('Disconnect', {
  ...STUDIO_FAILURES,
  success: ConnectionStateSchema,
});

/**
 * One page of the Snapshot Finder's gallery: recent photographs from the place its filters name (Germany by default) whose capture date lies in the rolling
 * five-year window, narrowed by the scene preset and the free text of its filters, from the cursor of its payload or from
 * the first page when the payload has none.
 */
export const SearchSnapshots = Rpc.make('SearchSnapshots', {
  ...STUDIO_FAILURES,
  payload: SnapshotSearchStartSchema,
  success: SnapshotPageSchema,
});

/**
 * The detail of one snapshot by its id, fetched from its provider when the lightbox opens: its large preview, EXIF,
 * dates with their evidence, licence and attribution. It fails not found for a photograph the provider does not hold.
 */
export const SnapshotDetail = Rpc.make('SnapshotDetail', {
  ...STUDIO_FAILURES,
  payload: SnapshotDetailRequestSchema,
  success: SnapshotDetailSchema,
});

/**
 * The snapshots the signed-in user saved as favorites, newest first, each with the finder's record of it, the time its
 * licence was checked, its rating and its notes.
 */
export const ListSnapshotFavorites = Rpc.make('ListSnapshotFavorites', {
  ...STUDIO_FAILURES,
  success: SnapshotFavoritesSchema,
});

/**
 * Saves a snapshot as a favorite, storing the finder's record of it and never its bytes; saving it again refreshes the
 * record and its licence check and keeps its rating and notes.
 */
export const FavoriteSnapshot = Rpc.make('FavoriteSnapshot', {
  ...STUDIO_FAILURES,
  payload: SnapshotFavoriteRequestSchema,
  success: SnapshotChoiceRequestSchema,
});

/**
 * Removes a snapshot from the favorites with its rating and notes.
 */
export const UnfavoriteSnapshot = Rpc.make('UnfavoriteSnapshot', {
  ...STUDIO_FAILURES,
  payload: SnapshotChoiceRequestSchema,
  success: SnapshotChoiceRequestSchema,
});

/**
 * Saves the rating and notes of a favorite snapshot; it fails not found for a snapshot that is no favorite.
 */
export const AssessSnapshot = Rpc.make('AssessSnapshot', {
  ...STUDIO_FAILURES,
  payload: SnapshotAssessmentSchema,
  success: SnapshotFavoriteSchema,
});

/**
 * The ids of the snapshots the signed-in user rejected.
 */
export const ListSnapshotRejections = Rpc.make('ListSnapshotRejections', {
  ...STUDIO_FAILURES,
  success: SnapshotRejectionsSchema,
});

/**
 * Rejects a snapshot, which the gallery then leaves out.
 */
export const RejectSnapshot = Rpc.make('RejectSnapshot', {
  ...STUDIO_FAILURES,
  payload: SnapshotChoiceRequestSchema,
  success: SnapshotChoiceRequestSchema,
});

/**
 * Takes the rejection of a snapshot back.
 */
export const UndoSnapshotRejection = Rpc.make('UndoSnapshotRejection', {
  ...STUDIO_FAILURES,
  payload: SnapshotChoiceRequestSchema,
  success: SnapshotChoiceRequestSchema,
});

/**
 * The search defaults the signed-in user saved, or the filters' own defaults while none are saved.
 */
export const SnapshotPreferences = Rpc.make('SnapshotPreferences', {
  ...STUDIO_FAILURES,
  success: SnapshotPreferencesSchema,
});

/**
 * Saves the search defaults, licence mode included, which apply to a search whose address names no filter.
 */
export const SaveSnapshotPreferences = Rpc.make('SaveSnapshotPreferences', {
  ...STUDIO_FAILURES,
  payload: SnapshotPreferencesSchema,
  success: SnapshotPreferencesSchema,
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
  GroupProgress,
  ResultInfo,
  GenerationProgress,
  Repeat,
  AddToGroup,
  DeleteGeneration,
  DeleteGroup,
  Favorite,
  Unfavorite,
  ConnectionStatus,
  Connect,
  Disconnect,
  SearchSnapshots,
  SnapshotDetail,
  ListSnapshotFavorites,
  FavoriteSnapshot,
  UnfavoriteSnapshot,
  AssessSnapshot,
  ListSnapshotRejections,
  RejectSnapshot,
  UndoSnapshotRejection,
  SnapshotPreferences,
  SaveSnapshotPreferences,
) {}
