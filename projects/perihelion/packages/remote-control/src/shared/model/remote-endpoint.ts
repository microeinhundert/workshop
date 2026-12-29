// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Context, Duration, Function } from 'effect';

/**
 * How long a request to Remote Control may wait for its answer. The stage answers within a frame, but one that stores
 * drawings only once it has read them: in about a second, or six or seven where others wait before them (the stage's
 * `DrawingQueue.h` counts on these ten), so a request still unanswered after this finds no stage running.
 */
export const REMOTE_ANSWER_DEADLINE = Duration.seconds(10);

/**
 * Where the stage serves Remote Control: its host and the ports of the HTTP and the WebSocket server.
 */
export interface RemoteEndpoint {
  readonly host: string;
  readonly httpPort: number;
  readonly webSocketPort: number;
}

/**
 * Where the stage serves Remote Control on this machine: the loopback
 * address only, HTTP on 30010 and WebSocket on 30020 (ADR 0037).
 */
export const STAGE_ENDPOINT: RemoteEndpoint = {
  host: '127.0.0.1',
  httpPort: 30_010,
  webSocketPort: 30_020,
};

/**
 * The endpoint a program reaches the stage at: {@link STAGE_ENDPOINT}
 * unless a caller, such as a test with a stand-in stage, provides another.
 */
export const StageEndpoint = Context.Reference<RemoteEndpoint>('@microeinhundert/perihelion-remote-control/shared/model/remote-endpoint/StageEndpoint', {
  defaultValue: Function.constant(STAGE_ENDPOINT),
});
