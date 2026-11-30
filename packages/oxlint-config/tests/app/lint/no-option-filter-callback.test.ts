import { noOptionFilterCallback } from '#src/app/lint/no-option-filter-callback.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'optionFilterCallback',
};

ruleTester.run('studio/no-option-filter-callback', noOptionFilterCallback, {
  invalid: [
    {
      code: 'Array.filterMap(items, (item) => Option.some(item));',
      errors: [ERROR],
      name: 'an Option.some expression body, data-first',
    },
    {
      code: 'pipe(items, Array.filterMap((item) => Option.fromNullishOr(item.value)));',
      errors: [ERROR],
      name: 'an Option call in the data-last form',
    },
    {
      code: 'Array.filterMap(items, (item) => (item > 1 ? Option.some(item) : Option.none()));',
      errors: [ERROR, ERROR],
      name: 'both branches of a conditional',
    },
    {
      code: 'Array.filterMap(items, (item) => { if (item > 1) { return Option.some(item); } return Option.none(); });',
      errors: [ERROR, ERROR],
      name: 'return statements',
    },
    {
      code: "import { Array as A, Option as O } from 'effect'; A.filterMap(items, (item) => O.liftPredicate(item, isOpen));",
      errors: [ERROR],
      name: 'aliased imports',
    },
    {
      code: "import { filterMap } from 'effect/Array'; import { some } from 'effect/Option'; filterMap(items, (item) => some(item));",
      errors: [ERROR],
      name: 'named imports',
    },
    {
      code: 'Record.filterMap(entries, (value) => Option.fromNullishOr(value));',
      errors: [ERROR],
      name: 'Record.filterMap',
    },
    {
      code: 'Array.partition(items, (item) => Option.some(item));',
      errors: [ERROR],
      name: 'Array.partition',
    },
    {
      code: 'Option.filterMap(found, function (value) { return Option.some(value); });',
      errors: [ERROR],
      name: 'a function expression of Option.filterMap',
    },
    {
      code: 'Chunk.filterMap(chunk, (item) => Option.some(item) as Option.Option<number>);',
      errors: [ERROR],
      name: 'behind a type assertion',
    },
    {
      code: 'Array.filterMap(items, (item) => pipe(item, Option.liftPredicate(isOpen)));',
      errors: [ERROR],
      name: 'a pipe into an Option call',
    },
  ],
  valid: [
    'Array.filterMap(items, (item) => Result.succeed(item));',
    'Array.filterMap(items, (item) => (item > 1 ? Result.succeed(item) : Result.failVoid));',
    'Array.filterMap(items, (item) => { if (item > 1) { return Result.succeed(item); } return Result.failVoid; });',
    'pipe(items, Array.filterMap((item) => Result.succeed(item)));',
    'Array.map(items, (item) => Option.some(item));',
    'Array.flatMap(items, (item) => Option.toArray(Option.some(item)));',
    'Record.filter(entries, (value) => Option.isSome(value));',
    'Array.filterMap(items, (item) => { const read = () => Option.some(item); return Result.succeed(read()); });',
    'Array.filterMap(items, Result.succeed);',
    'Foo.filterMap(items, (item) => Option.some(item));',
  ],
});
