import { Context, Schema } from 'effect';

import type { EventBus } from '@/shared/model/domain-events';

/**
 * What the connection use cases announce: the provider connection changed.
 */
export const ConnectionEventSchema = Schema.TaggedUnion({
  ConnectionChanged: { connected: Schema.Boolean },
});

/**
 * One event of the connections slice.
 */
export type ConnectionEvent = typeof ConnectionEventSchema.Type;

/**
 * The bus the connection use cases publish their events on.
 */
export class ConnectionEvents extends Context.Service<ConnectionEvents, EventBus<ConnectionEvent>>()('flux-person-compose-studio/features/connections/model/connection-events/ConnectionEvents') {}
