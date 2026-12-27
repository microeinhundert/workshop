import { Array, Effect, Function, Layer, Match, Option, pipe, Redacted, Ref, Schema, String, Struct } from 'effect';
import { HttpClient, type HttpClientRequest, HttpClientResponse } from 'effect/http';

/**
 * The address the Launcher of a test reports to.
 */
export const LAUNCHER_ADDRESS = Option.some(Redacted.make('https://launcher@sentry.test/1'));

/**
 * The address the Stage of a test reports to.
 */
export const STAGE_ADDRESS = Option.some(Redacted.make('https://stage@sentry.test/2'));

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
 * A stand-in for Sentry that takes every envelope and sends nothing anywhere: gives the client that reaches it, and
 * what it was sent so far.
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
 * How often a text stands in what was sent.
 */
export const countIn = (sent: string, text: string) => {
  return String.split(sent, text).length - 1;
};

/**
 * Reads the name of a transaction from a line of an envelope that holds one.
 */
const decodeTransaction = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      transaction: Schema.String,
      type: Schema.Literal('transaction'),
    }),
  ),
);

/**
 * The names of the traces that were sent, in their order.
 */
export const tracesIn = (sent: string) => {
  return pipe(
    String.split(sent, '\n'),
    Array.map((line) => {
      return decodeTransaction(line);
    }),
    Array.getSomes,
    Array.map(Struct.get('transaction')),
  );
};
