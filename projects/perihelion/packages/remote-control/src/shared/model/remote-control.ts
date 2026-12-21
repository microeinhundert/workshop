import { Context, type Effect, type Option, type Schema } from 'effect';

import type { RemoteAnswerUnreadable, RemoteCallRefused, RemoteControlUnreachable } from '#src/shared/model/remote-control-failures.ts';

/**
 * One request to a route of Remote Control (`/remote/object/call`, `/remote/info`, …): its verb, its path and, for a
 * `PUT`, its JSON body.
 */
export interface RemoteRequest {
  readonly body: Option.Option<Schema.Json>;
  readonly route: string;
  readonly verb: 'GET' | 'PUT';
}

/**
 * Remote Control's answer to a request: its status and its JSON body, none where the body is empty.
 */
export interface RemoteResponse {
  readonly body: Option.Option<Schema.Json>;
  readonly status: number;
}

/**
 * The connection to Remote Control: sends one request to one of its routes and gives the answer, whatever its status.
 */
export interface RemoteControlPort {
  /**
   * Sends a request and waits for its answer. Fails with `RemoteControlUnreachable` where the server is out of reach or
   * answers nothing in time, with `RemoteAnswerUnreadable` where its answer is no JSON, and with `RemoteCallRefused`
   * where the answer it receives is a redirect, which it does not follow.
   */
  readonly send: (request: RemoteRequest) => Effect.Effect<RemoteResponse, RemoteAnswerUnreadable | RemoteCallRefused | RemoteControlUnreachable>;
}

/**
 * The connection to the stage's Remote Control, over HTTP (`HttpRemoteControl`) or WebSocket
 * (`WebSocketRemoteControl`), which carry the same requests and answers.
 */
export class RemoteControl extends Context.Service<RemoteControl, RemoteControlPort>()('@microeinhundert/perihelion-remote-control/shared/model/remote-control/RemoteControl') {}
