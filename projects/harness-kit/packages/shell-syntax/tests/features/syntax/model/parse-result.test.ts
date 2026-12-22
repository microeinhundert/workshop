import { assert, describe, it } from '@effect/vitest';
import { Effect, pipe, Schema, String } from 'effect';

import { parse } from '#src/features/parser/model/parse.ts';
import { ParseResult } from '#src/features/syntax/model/parse-result.ts';

/**
 * The codec of a parse result as JSON text.
 */
const ParseResultJson = Schema.fromJsonString(ParseResult);

/**
 * A parse result encoded to JSON text and decoded back; the effect needs no services, which the recursive codec would
 * otherwise leak into its requirements.
 */
const roundTrip = Effect.fn('roundTrip')(function* (result: ParseResult) {
  const json = yield* Schema.encodeEffect(ParseResultJson)(result);

  return yield* Schema.decodeEffect(ParseResultJson)(json);
});

describe('ParseResult', () => {
  it.effect('encodes a parsed tree to JSON and decodes it back unchanged', () => {
    return Effect.gen(function* () {
      const parsed = parse('cd sub && FOO=1 sudo git push "$(git rev-parse HEAD)" <<EOF | sh\nls\nEOF\nif a; then (b); fi');

      const decoded = yield* roundTrip(parsed);

      assert.deepStrictEqual(decoded, parsed);
    });
  });

  it.effect('round-trips a partial result with its failures, and with why the parse stopped', () => {
    return Effect.gen(function* () {
      const partial = parse("echo 'unterminated");
      const stopped = parse(pipe('$(', String.repeat(20_000)));

      const decodedPartial = yield* roundTrip(partial);
      const decodedStopped = yield* roundTrip(stopped);

      assert.deepStrictEqual([partial._tag, stopped._tag], ['Partial', 'Partial']);
      assert.deepStrictEqual([decodedPartial, decodedStopped], [partial, stopped]);
    });
  });
});
