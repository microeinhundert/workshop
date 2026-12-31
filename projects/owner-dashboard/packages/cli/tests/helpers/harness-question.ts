import { Effect, Schema } from 'effect';

import { keeping } from '#src/features/keeping/lib/keeping.ts';
import { RequestSchema } from '#src/features/keeping/model/hook-call.ts';

/**
 * Writes what the harness asks.
 */
const encodeRequest = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * Reads what the harness asks.
 */
const decodeRequest = Schema.decodeEffect(RequestSchema);

/**
 * What a session is told after a call, as the harness sends it.
 */
export const answered = Effect.fnUntraced(function* (call: Schema.JsonObject) {
  const text = yield* encodeRequest({
    input: call,
    protocol: 1,
  });

  const { input } = yield* decodeRequest(text);

  return yield* keeping(input);
});
