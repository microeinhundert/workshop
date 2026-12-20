import { Context, type Effect, type PubSub, type Scope } from 'effect';

import type { RemoteControlUnreachable } from '#src/shared/model/remote-control-failures.ts';

/**
 * What a WebSocket connection to Remote Control carries beside the answers to requests: the messages the server pushes
 * on its own, and the messages a client sends to the routes that start and end them.
 */
export interface RemoteControlPushesPort {
  /**
   * Fails with `RemoteControlUnreachable` once the connection closes; it never succeeds.
   */
  readonly closed: Effect.Effect<never, RemoteControlUnreachable>;
  /**
   * Sends a message with its name and no parameters, such as `stage.subscribe`, and waits for no answer: the routes
   * that take one answer nothing. Fails with `RemoteControlUnreachable` where the connection refuses to send.
   */
  readonly post: (messageName: string) => Effect.Effect<void, RemoteControlUnreachable>;
  /**
   * The text of every message the server pushes from now on that answers no request, for as long as the scope lasts.
   */
  readonly subscribe: Effect.Effect<PubSub.Subscription<string>, never, Scope.Scope>;
}

/**
 * The messages a WebSocket connection to the stage's Remote Control pushes and posts (`webSocketRemoteControlLayer`).
 */
export class RemoteControlPushes extends Context.Service<RemoteControlPushes, RemoteControlPushesPort>()('@microeinhundert/perihelion-remote-control/shared/model/remote-control-pushes/RemoteControlPushes') {}
