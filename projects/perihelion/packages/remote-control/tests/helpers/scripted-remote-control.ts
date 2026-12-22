import { Array, Effect, Layer, Option, Ref, type Schema } from 'effect';

import { RemoteControl, type RemoteRequest, type RemoteResponse } from '#src/shared/model/remote-control.ts';

/**
 * A stand-in for Remote Control that records every request and answers each with the response the script gives it. It
 * lets the other fibers take a turn before it answers, as a real server does, so requests that start together overlap.
 */
export const scriptedRemoteControl = Effect.fnUntraced(function* (answer: (request: RemoteRequest) => RemoteResponse) {
  const requests = yield* Ref.make<readonly RemoteRequest[]>([]);

  const layer = Layer.succeed(
    RemoteControl,
    RemoteControl.of({
      send: (request) => {
        return Ref.update(requests, Array.append(request)).pipe(Effect.andThen(Effect.yieldNow), Effect.as(answer(request)));
      },
    }),
  );

  return {
    layer,
    requests: Ref.get(requests),
  };
});

/**
 * An answer of Remote Control with the status and, where given, the JSON body.
 */
export const answered = (status: number, body?: Schema.Json): RemoteResponse => {
  return {
    body: Option.fromUndefinedOr(body),
    status,
  };
};

/**
 * The bodies of the recorded requests, none where a request had none.
 */
export const bodiesOf = (requests: readonly RemoteRequest[]) => {
  return Array.map(requests, (request) => {
    return Option.getOrNull(request.body);
  });
};
