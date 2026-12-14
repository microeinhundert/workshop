import { Effect, Predicate } from 'effect';
import type { HttpClientResponse } from 'effect/http';

import { decodedBody, providerFailure } from '#src/shared/lib/provider-answers.ts';
import { COMMONS } from '#src/shared/model/provider-voice.ts';
import { ProviderResponseInvalid, type SnapshotProviderFailureReason } from '#src/shared/model/snapshot-failures.ts';

/**
 * What every answer of the Commons API may hold besides its result: the error it reports instead.
 */
interface CommonsAnswer {
  readonly error?: {
    readonly code: string;
  };
}

/**
 * A Commons failure of one kind, with its message and, when there is one, the cause it keeps for the server.
 */
export const commonsFailure = (reason: SnapshotProviderFailureReason, message: string, cause?: unknown) => {
  return providerFailure(COMMONS, {
    cause,
    message,
    reason,
  });
};

/**
 * How a successful response is read: its body decoded by `decode`, then turned into a result by `valueOf`. A body that
 * does not decode, or one that reports an error, is `invalid-response`.
 */
export const readerOf = <Answer extends CommonsAnswer, DecodeFailure, Value, Failure>(decode: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<Answer, DecodeFailure>, valueOf: (answer: Answer) => Effect.Effect<Value, Failure>) => {
  const body = decodedBody(COMMONS, decode);

  return Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
    const answer = yield* body(response);

    if (Predicate.isNotUndefined(answer.error)) {
      return yield* commonsFailure(ProviderResponseInvalid.make(), `Wikimedia Commons reported the error ${answer.error.code}`);
    }

    return yield* valueOf(answer);
  });
};
