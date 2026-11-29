import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Function, pipe, Result, Schema } from 'effect';

import { decodeRef } from '#tests/helpers/addresses.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * A log entry's route label, when it has one.
 */
const RoutedLog = Schema.Struct({
  annotations: Schema.Struct({
    route: Schema.String,
  }),
});

/**
 * Decodes the log lines that carry a route label.
 */
const decodeRoutedLog = Schema.decodeUnknownOption(Schema.fromJsonString(RoutedLog));

describe('Studio RPC request logs', () => {
  it.effect('label the logs of an RPC request with the one route the request is served under', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const generation = yield* fixture.completed;
      const client = yield* fixture.rpc();
      const address = yield* decodeRef(generation.ref);

      yield* client.Favorite(address);

      const lines = yield* fixture.everyLoggedLine;

      const routes = pipe(
        lines,
        Array.filterMap((line) => {
          return Result.fromOption(decodeRoutedLog(line), Function.constVoid);
        }),
        Array.map(({ annotations }) => {
          return annotations.route;
        }),
        Array.dedupe,
      );

      assert.deepStrictEqual(routes, ['/rpc(/)']);
    });
  });
});
