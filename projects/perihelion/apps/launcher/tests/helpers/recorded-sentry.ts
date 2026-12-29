import { provideBuilt } from '@microeinhundert/effect-kit';
import * as Sentry from '@microeinhundert/sentry';
import { Array, Effect, Function, Layer, Match, Option, pipe, Redacted, Ref, Schema, String, Struct } from 'effect';
import { HttpClient, type HttpClientRequest, HttpClientResponse } from 'effect/http';

import { withoutTraces } from '#src/shared/lib/launcher-trace.ts';

/**
 * The address the Launcher and the Stage of a test report to.
 */
export const SENTRY_ADDRESS = Option.some(Redacted.make('https://perihelion@sentry.test/1'));

/**
 * The text of a request.
 */
const textOf = ({ body }: HttpClientRequest.HttpClientRequest) => {
  return Match.value(body).pipe(
    Match.tag('Uint8Array', (bytes) => {
      return new TextDecoder().decode(bytes.body);
    }),
    Match.orElse(Function.constant('')),
  );
};

/**
 * A stand-in for Sentry that takes every envelope and sends nothing
 * anywhere: gives the client that reaches it, and what it was sent so far.
 */
export const recordedSentry = Effect.gen(function* () {
  const envelopes = yield* Ref.make<readonly string[]>([]);

  const client = HttpClient.make((request) => {
    return Effect.as(Ref.update(envelopes, Array.append(textOf(request))), HttpClientResponse.fromWeb(request, new Response()));
  });

  return {
    clientLayer: Layer.succeed(HttpClient.HttpClient, client),
    sent: Effect.map(Ref.get(envelopes), Array.join('\n')),
  };
});

/**
 * Runs the Launcher's part of a test as the Launcher does, with everything
 * it traces sent to a stand-in for Sentry: gives what was sent.
 */
export const tracesOf = Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) {
  const { clientLayer, sent } = yield* recordedSentry;

  const reportsLayer = Sentry.layer({
    dsn: Redacted.make('https://launcher@sentry.test/1'),
    tracesSampleRate: 1,
  });

  yield* effect.pipe(withoutTraces, provideBuilt(Layer.provide(reportsLayer, clientLayer)));

  return yield* sent;
});

/**
 * How often a text stands in what was sent.
 */
export const countIn = (sent: string, text: string) => {
  return String.split(sent, text).length - 1;
};

/**
 * The trace an event or a transaction is part of.
 */
const Contexts = Schema.Struct({
  trace: Schema.Struct({
    trace_id: Schema.String,
  }),
});

/**
 * Reads the name and the trace of a transaction from a line of an envelope that holds one.
 */
const decodeTransaction = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      contexts: Contexts,
      transaction: Schema.String,
      type: Schema.Literal('transaction'),
    }),
  ),
);

/**
 * Reads an error and its trace from a line of an envelope that holds one.
 */
const decodeFailure = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      contexts: Contexts,
      exception: Schema.Struct({
        values: Schema.NonEmptyArray(
          Schema.Struct({
            type: Schema.String,
            value: Schema.optionalKey(Schema.String),
          }),
        ),
      }),
    }),
  ),
);

/**
 * What a reader makes of the lines that were sent, but for those it does not read.
 */
const readFrom = <Value>(sent: string, read: (line: string) => Option.Option<Value>) => {
  return pipe(
    String.split(sent, '\n'),
    Array.map((line) => {
      return read(line);
    }),
    Array.getSomes,
  );
};

/**
 * The names of the traces that were sent, in their order.
 */
export const tracesIn = (sent: string) => {
  return Array.map(readFrom(sent, decodeTransaction), Struct.get('transaction'));
};

/**
 * The ids of the traces that were sent, in their order.
 */
export const traceIdsIn = (sent: string) => {
  return Array.map(readFrom(sent, decodeTransaction), ({ contexts }) => {
    return contexts.trace.trace_id;
  });
};

/**
 * The errors that were sent, in their order: what each is called and says, without what caused it, and its trace.
 */
export const failuresIn = (sent: string) => {
  return Array.map(readFrom(sent, decodeFailure), ({ contexts, exception }) => {
    const { type, value } = Array.lastNonEmpty(exception.values);

    return {
      traceId: contexts.trace.trace_id,
      type,
      value,
    };
  });
};
