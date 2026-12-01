import { noOptionInFilterMap } from '#src/app/lint/no-option-in-filter-map.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports, for the given `filterMap`.
 */
const errorOf = (callee: string) => {
  return {
    data: {
      callee,
    },
    messageId: 'optionFilter',
  };
};

/**
 * The diagnostic of `Array.filterMap`.
 */
const ARRAY_ERROR = errorOf('Array.filterMap');

ruleTester.run('studio/no-option-in-filter-map', noOptionInFilterMap, {
  invalid: [
    {
      code: 'const found = Array.filterMap(names, (name) => Option.fromNullishOr(lookup(name)));',
      errors: [ARRAY_ERROR],
      name: 'a data-first call whose callback returns an Option from an expression body',
    },
    {
      code: 'const kept = pipe(names, Array.filterMap((name) => { if (wanted(name)) { return Option.some(name); } return Option.none(); }));',
      errors: [ARRAY_ERROR],
      name: 'a data-last call whose callback returns an Option from a block',
    },
    {
      code: 'const kept = Array.filterMap(values, (value) => (value > 0 ? Option.some(value) : Option.none()));',
      errors: [ARRAY_ERROR],
      name: 'a callback that returns an Option from either branch of a conditional',
    },
    {
      code: 'const kept = Array.filterMap(values, Option.fromNullishOr);',
      errors: [ARRAY_ERROR],
      name: 'an Option function passed by reference',
    },
    {
      code: 'const kept = Array.filterMap(values, Option.liftPredicate(isWanted));',
      errors: [ARRAY_ERROR],
      name: 'a predicate lifted into an Option',
    },
    {
      code: 'const kept = Array.filterMap(values, Option.liftNullishOr(read));',
      errors: [ARRAY_ERROR],
      name: 'a nullish-returning function lifted into an Option',
    },
    {
      code: 'const kept = Array.filterMap(options, Option.map(String.trim));',
      errors: [ARRAY_ERROR],
      name: 'the data-last form of a dual Option function, which returns an Option',
    },
    {
      code: 'const kept = Chunk.filterMap(chunk, (value) => Option.map(parse(value), String.trim));',
      errors: [errorOf('Chunk.filterMap')],
      name: 'the filterMap of another collection, with a data-first Option.map',
    },
    {
      code: 'const kept = Effect.filterMap(values, (value) => Option.some(value));',
      errors: [errorOf('Effect.filterMap')],
      name: 'the filterMap of Effect',
    },
    {
      code: "import { Array as Arr, Option as O } from 'effect'; const kept = Arr.filterMap(values, (value) => O.some(value));",
      errors: [errorOf('Arr.filterMap')],
      name: 'aliased imports',
    },
    {
      code: 'const kept = Array.filterMap(values, Option.some);',
      errors: [
        {
          message:
            '`Array.filterMap` takes a `Filter`, a function that returns a `Result` (`Result.succeed(value)` keeps the value, `Result.failVoid` drops the element), and reads an `Option` as no success: it drops every element (`Channel.filterMap` passes `undefined` on in its place). Return a `Result`, wrap the function with `Filter.fromPredicateOption`, or map to Options and keep the `Some`s with `Array.getSomes(Array.map(…))`.',
        },
      ],
      name: 'the message names the right forms',
    },
  ],
  valid: [
    'const kept = Array.filterMap(values, (value) => (value > 0 ? Result.succeed(value) : Result.failVoid));',
    'const kept = Array.filterMap(values, Filter.fromPredicateOption((value) => Option.some(value)));',
    'const kept = Array.getSomes(Array.map(values, Option.fromNullishOr));',
    'const kept = Array.filterMap(values, (value) => { const later = () => Option.some(value); return Result.succeed(later); });',
    'const kept = Array.filterMap(values, parse);',
    'const kept = Array.map(values, (value) => Option.some(value));',
    "import { Flag } from 'effect/cli'; const flag = Flag.filterMap(count, (value) => Option.some(value), () => 'not a count');",
    "import { Array } from 'other'; const kept = Array.filterMap(values, Option.some);",
  ],
});
