import { provideBuilt } from '@microeinhundert/effect-kit';
import { Array, type Duration, Effect, Function, Layer, Match, Number, Option, pipe, Redacted, Ref, String } from 'effect';
import { HttpClient, HttpClientError, type HttpClientRequest, HttpClientResponse } from 'effect/http';

import { layer } from '#src/app/sentry.ts';
import type { SentryOptions } from '#src/shared/lib/sentry-options.ts';

/**
 * The DSN of the stand-in Sentry project.
 */
export const TEST_DSN = 'https://abc123@o1.ingest.sentry.io/42';

/**
 * The envelope URL of {@link TEST_DSN}.
 */
export const TEST_ENVELOPE_URL = 'https://o1.ingest.sentry.io/api/42/envelope/';

/**
 * One envelope the stand-in Sentry received.
 */
export interface SentEnvelope {
  readonly auth: string;
  readonly body: string;
  readonly url: string;
}

/**
 * How the stand-in Sentry answers: a status with headers, a failed connection, or a client that dies with an error
 * whose message holds the DSN (`defect`), with a value that throws for whoever looks at it (`unreadable-defect`) or
 * with an error that throws for whoever reads its message (`wordless-defect`).
 */
export type SentryAnswer =
  | 'defect'
  | 'network'
  | 'unreadable-defect'
  | 'wordless-defect'
  | {
      readonly headers?: {
        readonly [name: string]: string;
      };
      readonly status: number;
    };

/**
 * The text of a request's body; a request without one has the empty text.
 */
const bodyOf = (request: HttpClientRequest.HttpClientRequest) => {
  return Match.value(request.body).pipe(
    Match.tag('Uint8Array', (body) => {
      return new TextDecoder().decode(body.body);
    }),
    Match.orElse(Function.constant('')),
  );
};

/**
 * The death of a client by a revoked proxy, which throws for whoever looks at it.
 */
const UNREADABLE_DEFECT = Effect.suspend(() => {
  const { proxy, revoke } = Proxy.revocable({}, {});

  revoke();

  return Effect.die(proxy);
});

/**
 * The death of a client by an error that throws for whoever reads its message.
 */
const WORDLESS_DEFECT = Effect.suspend(() => {
  const wordless: unknown = Object.create(Error.prototype, {
    message: {
      get: () => {
        return Option.getOrThrow(Option.none<string>());
      },
    },
  });

  return Effect.die(wordless);
});

/**
 * The response of an answer to a request.
 */
const respond = (request: HttpClientRequest.HttpClientRequest, answer: SentryAnswer): Effect.Effect<HttpClientResponse.HttpClientResponse, HttpClientError.HttpClientError> => {
  return Match.value(answer).pipe(
    Match.when('defect', () => {
      return Effect.die(new RangeError(`client broke sending to ${TEST_DSN}`));
    }),
    Match.when('unreadable-defect', Function.constant(UNREADABLE_DEFECT)),
    Match.when('wordless-defect', Function.constant(WORDLESS_DEFECT)),
    Match.when('network', () => {
      return Effect.fail(
        new HttpClientError.HttpClientError({
          reason: new HttpClientError.TransportError({
            request,
          }),
        }),
      );
    }),
    Match.orElse((status) => {
      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          new Response(null, {
            headers: status.headers ?? {},
            status: status.status,
          }),
        ),
      );
    }),
  );
};

/**
 * The answer of a Sentry that accepts every envelope.
 */
const ACCEPTED: SentryAnswer = {
  status: 200,
};

/**
 * A stand-in Sentry: an HTTP client that records every envelope it gets and answers each with the given answer, after
 * the given delay when one is given; `answered` counts the answers a sender waited for.
 */
export const makeRecordingSentry = Effect.fnUntraced(function* (answer: SentryAnswer = ACCEPTED, delay: Option.Option<Duration.Input> = Option.none()) {
  const answered = yield* Ref.make(0);
  const sent = yield* Ref.make<readonly SentEnvelope[]>([]);

  const pause = Option.match(delay, {
    onNone: Function.constant(Effect.void),
    onSome: Effect.sleep,
  });

  const client = HttpClient.make((request, url) => {
    const received = Array.append({
      auth: request.headers['x-sentry-auth'] ?? '',
      body: bodyOf(request),
      url: url.href,
    });

    return Ref.update(sent, received).pipe(Effect.andThen(pause), Effect.andThen(respond(request, answer)), Effect.tap(Ref.update(answered, Number.increment)));
  });

  return {
    answered: Ref.get(answered),
    client,
    sent: Ref.get(sent),
  };
});

/**
 * The Sentry layer of the given options over the given stand-in Sentry.
 */
export const layerOverSentry = (options: Omit<SentryOptions, 'dsn'>, client: HttpClient.HttpClient) => {
  return layer({
    ...options,
    dsn: Redacted.make(TEST_DSN),
  }).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, client)));
};

/**
 * Runs an effect under the Sentry layer of the given options over a stand-in Sentry,
 * closes the layer and answers the effect's value with the envelopes the stand-in got.
 */
export const runWithSentry = Effect.fnUntraced(function* <Value, Failure>(effect: Effect.Effect<Value, Failure>, options: Omit<SentryOptions, 'dsn'> = {}, answer: SentryAnswer = ACCEPTED) {
  const sentry = yield* makeRecordingSentry(answer);

  const value = yield* effect.pipe(provideBuilt(layerOverSentry(options, sentry.client)));

  return {
    sent: yield* sentry.sent,
    value,
  };
});

/**
 * The bodies of the envelopes sent, joined, for a test that asks only whether a field was sent.
 */
export const bodiesOf = (sent: readonly SentEnvelope[]) => {
  return pipe(
    sent,
    Array.map((envelope) => {
      return envelope.body;
    }),
    Array.join('\n'),
  );
};

/**
 * Whether the envelopes sent hold the given text.
 */
export const holdsText = (sent: readonly SentEnvelope[], text: string) => {
  return pipe(bodiesOf(sent), String.includes(text));
};

/**
 * How many times the envelopes sent hold the given text.
 */
export const countOf = (sent: readonly SentEnvelope[], text: string) => {
  return pipe(bodiesOf(sent), String.split(text), Array.length) - 1;
};
