import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, HashMap, HashSet, Order, Struct } from 'effect';

import { OPTIONAL_ARGUMENTS, VARIADIC_FUNCTIONS } from '#src/shared/model/handed-on-functions.ts';
import { functionsTakingIndex } from '#tests/helpers/index-takers.ts';

/**
 * Why a constructor that takes its elements as arguments is left out.
 */
const SHOWS_THE_INDEX = 'the index becomes an element, and the type of the result shows it, so the next use of the elements fails the type check';

/**
 * Why a function that ends in an overload with an object of options is left out.
 */
const TAKEN_BY_AN_OVERLOAD_WITHOUT_IT = 'an overload that takes the value alone lets the call through, and the code reads only the options it knows from the index, which has none';

/**
 * The functions that take the index without a type error and are left out of the tables, each with the reason.
 */
const LEFT_OUT = {
  'Array.make': SHOWS_THE_INDEX,
  'Chunk.make': SHOWS_THE_INDEX,
  'Codegen.code': 'a template tag: no list holds the `TemplateStringsArray` it takes first',
  'Effect.fn': 'the type checker refuses it for a list of names and of bodies: only an element of type `never` gets through',
  'HashSet.make': SHOWS_THE_INDEX,
  'JsonSchema.fromSchemaOpenApi3_0': TAKEN_BY_AN_OVERLOAD_WITHOUT_IT,
  'JsonSchema.fromSchemaOpenApi3_1': TAKEN_BY_AN_OVERLOAD_WITHOUT_IT,
  'Match.is': 'the index becomes a literal it matches, and the type of the refinement shows it',
  'MutableHashSet.make': SHOWS_THE_INDEX,
  'Schedule.cron': 'the type checker refuses it for a list of texts, and a parsed `Cron` keeps its own zone, so the code never reads the index',
  'Stream.make': SHOWS_THE_INDEX,
  'Tuple.make': SHOWS_THE_INDEX,
  'TxHashSet.make': SHOWS_THE_INDEX,
};

// A live clock, since the type checker runs in a process of its own.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('The functions that take a further argument', (it) => {
  it.effect(
    'are every function of the installed Effect that takes the index Array.map hands it, those left out with a reason aside',
    () => {
      return Effect.gen(function* () {
        const taking = yield* functionsTakingIndex;
        const named = [...VARIADIC_FUNCTIONS, ...HashMap.keys(OPTIONAL_ARGUMENTS), ...Struct.keys(LEFT_OUT)];

        assert.deepStrictEqual(Array.sort(taking, Order.String), Array.sort(named, Order.String));
      });
    },
    60_000,
  );

  it('are told in one table each', () => {
    const optional = HashSet.fromIterable(HashMap.keys(OPTIONAL_ARGUMENTS));

    assert.strictEqual(HashSet.size(HashSet.intersection(VARIADIC_FUNCTIONS, optional)), 0);
  });
});
