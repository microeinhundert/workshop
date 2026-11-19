import { Schema } from 'effect';
import { Rpc, RpcGroup } from 'effect/rpc';

import { GalleryPageSchema } from '@/features/generations/model/gallery-views';
import { GenerationDeletionSchema } from '@/features/generations/model/generation-views';
import { GroupDeletionSchema, GroupStateSchema } from '@/features/generations/model/group-views';
import { ResultInfoSchema } from '@/features/results/model/result-views';
import { ConnectionStateSchema } from '@/shared/model/connection-state';
import { StudioFailureSchema } from '@/shared/model/errors';
import { GenerationAddressSchema } from '@/shared/model/identity';

/**
 * Path of the Worker endpoint that answers the calls; the browser client posts to it with a trailing slash.
 */
export const STUDIO_RPC_PATH = '/rpc';

/**
 * The BFL API key a user connects with, also posted by the connection page's form.
 */
export const ConnectionRequestSchema = Schema.Struct({ key: Schema.String });

/**
 * The connection page's form, which posts a {@link ConnectionRequestSchema}.
 */
export const ConnectionFormSchema = Schema.fromFormData(ConnectionRequestSchema);

/**
 * One page of the gallery, from the cursor of its payload or from the newest generation when the payload has none.
 */
export const ListGenerations = Rpc.make('ListGenerations', { error: StudioFailureSchema, payload: { cursor: Schema.optionalKey(Schema.String) }, success: GalleryPageSchema });

/**
 * The saved state of a generation group.
 */
export const GroupStatus = Rpc.make('GroupStatus', { error: StudioFailureSchema, payload: GenerationAddressSchema, success: GroupStateSchema });

/**
 * The details of a finished generation its result page shows.
 */
export const ResultInfo = Rpc.make('ResultInfo', { error: StudioFailureSchema, payload: GenerationAddressSchema, success: ResultInfoSchema });

/**
 * Removes the signed-in user's saved key.
 */
export const Disconnect = Rpc.make('Disconnect', { error: StudioFailureSchema, success: ConnectionStateSchema });

/**
 * The calls Studio pages make to the Worker, each answered for the signed-in user. Successes are the view
 * schemas the pages render; failures are Studio's tagged errors.
 */
export class StudioRpcs extends RpcGroup.make(
  ListGenerations,
  GroupStatus,
  Rpc.make('GroupProgress', { error: StudioFailureSchema, payload: GenerationAddressSchema, stream: true, success: GroupStateSchema }),
  ResultInfo,
  Rpc.make('DeleteGeneration', { error: StudioFailureSchema, payload: GenerationAddressSchema, success: GenerationDeletionSchema }),
  Rpc.make('DeleteGroup', { error: StudioFailureSchema, payload: GenerationAddressSchema, success: GroupDeletionSchema }),
  Rpc.make('Connect', { error: StudioFailureSchema, payload: ConnectionRequestSchema, success: ConnectionStateSchema }),
  Disconnect,
) {}
