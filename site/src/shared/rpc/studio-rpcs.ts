import { Schema } from 'effect';
import { Rpc, RpcGroup } from 'effect/rpc';

import { GalleryPageSchema } from '@/features/generations/model/gallery-views';
import { GenerationDeletionSchema } from '@/features/generations/model/generation-views';
import { BulkDeletionSchema, GroupStateSchema } from '@/features/generations/model/group-views';
import { ResultInfoSchema } from '@/features/results/model/result-views';
import { StudioFailureSchema } from '@/shared/model/errors';
import { GenerationAddressSchema } from '@/shared/model/identity';
import { ConnectionStateSchema } from '@/shared/model/view-models';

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
 * The calls Studio pages make to the Worker, each answered for the signed-in user. Successes are the view
 * schemas the pages render; failures are Studio's tagged errors.
 */
export class StudioRpcs extends RpcGroup.make(
  Rpc.make('ListGenerations', { error: StudioFailureSchema, payload: { cursor: Schema.optionalKey(Schema.String) }, success: GalleryPageSchema }),
  Rpc.make('GroupStatus', { error: StudioFailureSchema, payload: GenerationAddressSchema, success: GroupStateSchema }),
  Rpc.make('GroupProgress', { error: StudioFailureSchema, payload: GenerationAddressSchema, stream: true, success: GroupStateSchema }),
  Rpc.make('ResultInfo', { error: StudioFailureSchema, payload: GenerationAddressSchema, success: ResultInfoSchema }),
  Rpc.make('DeleteGeneration', { error: StudioFailureSchema, payload: GenerationAddressSchema, success: GenerationDeletionSchema }),
  Rpc.make('DeleteGroup', { error: StudioFailureSchema, payload: GenerationAddressSchema, success: BulkDeletionSchema }),
  Rpc.make('Connect', { error: StudioFailureSchema, payload: ConnectionRequestSchema, success: ConnectionStateSchema }),
  Rpc.make('Disconnect', { error: StudioFailureSchema, success: ConnectionStateSchema }),
) {}
