import { Schema } from 'effect';

import { atLeast } from '#src/shared/model/measure-range.ts';

/**
 * The version of the stage's Remote Control API this client is built for: what `GetApi` answers as its version on a
 * stage whose functions, commands, ranges, state and WebSocket messages are the ones the client's schemas hold. The
 * stage raises it with every change a client would see, so the client takes this version alone: it asks before its
 * first operation and fails with `StageVersionUnsupported` where the stage names another. Raise it with the schemas.
 */
export const STAGE_API_VERSION = 2;

/**
 * What the stage's Remote Control API is (`api`): its version ({@link STAGE_API_VERSION}), and the stage's own
 * WebSocket messages, which Remote Control's route list does not name.
 */
export const StageApi = Schema.Struct({
  version: Schema.Int.check(atLeast(1)),
  webSocketMessages: Schema.Array(Schema.String),
});

/**
 * What the stage's Remote Control API is.
 */
export type StageApi = typeof StageApi.Type;
