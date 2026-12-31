// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { atLeast } from '#src/shared/model/measure-range.ts';

/**
 * The version of the stage's Remote Control API this client is built for: what `GetApi` answers as its version on a
 * stage whose functions, commands, ranges, state and WebSocket messages are the ones the client's schemas hold. The
 * stage raises it with every change a client would see, so the client takes this version alone: it asks before its
 * first operation and fails with `StageVersionUnsupported` where the stage names another. Raise it with the schemas.
 */
export const STAGE_API_VERSION = 14;

/**
 * What the stage's Remote Control API is (`api`): its version ({@link STAGE_API_VERSION}), and the stage's own
 * WebSocket messages, which Remote Control's route list does not name.
 */
export const StageApi = Schema.Struct({
  version: Schema.Int.check(atLeast(1)).annotate({
    description: 'The API version. It goes up with every change a client would see, so go on only where it is the one you were built for.',
  }),
  webSocketMessages: Schema.Array(Schema.String).annotate({
    description: 'The names of the WebSocket messages the Stage itself answers, which `GET /remote/info` does not list.',
  }),
});

/**
 * What the stage's Remote Control API is.
 */
export type StageApi = typeof StageApi.Type;
