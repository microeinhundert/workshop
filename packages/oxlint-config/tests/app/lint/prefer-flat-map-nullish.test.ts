import { preferFlatMapNullish } from '#src/app/lint/prefer-flat-map-nullish.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'flatMapNullish',
};

/**
 * The diagnostic of `Option.fromNullishOr` given to `Option.flatMap` as it is.
 */
const BARE_ERROR = {
  messageId: 'bareFromNullish',
};

/**
 * The diagnostic of `Array.flatMap` whose callback only returns `Option.toArray(Option.fromNullishOr(…))`.
 */
const ARRAY_ERROR = {
  messageId: 'arrayFlatMapNullish',
};

ruleTester.run('house/prefer-flat-map-nullish', preferFlatMapNullish, {
  invalid: [
    {
      code: 'const name = Option.flatMap(found, Option.fromNullishOr);',
      errors: [BARE_ERROR],
      name: 'data-first with Option.fromNullishOr as the callback',
    },
    {
      code: 'const name = pipe(found, Option.flatMap(Option.fromNullishOr));',
      errors: [BARE_ERROR],
      name: 'point-free in a pipe',
    },
    {
      code: 'const name = Option.flatMap(found, (value) => Option.fromNullishOr(value.name));',
      errors: [ERROR],
      name: 'an expression-bodied callback',
    },
    {
      code: 'const name = found.pipe(Option.flatMap((value) => { return Option.fromNullishOr(value.name); }));',
      errors: [ERROR],
      name: 'a block-bodied callback in a pipe method',
    },
    {
      code: 'const name = Option.flatMap(found, (value) => Option.fromNullishOr<string | null>(value.name));',
      errors: [ERROR],
      name: 'a callback with a type argument',
    },
    {
      code: "import { Option as O } from 'effect'; O.flatMap(found, (value) => O.fromNullishOr(value.name));",
      errors: [ERROR],
      name: 'an aliased import',
    },
    {
      code: "import * as O from 'effect/Option'; O.flatMap(found, (value) => O.fromNullishOr(value.name));",
      errors: [ERROR],
      name: 'a namespace import of the Option module',
    },
    {
      code: 'const name = Option.flatMap(found, function (value) { return Option.fromNullishOr(value.name); });',
      errors: [ERROR],
      name: 'a function expression callback',
    },
    {
      code: 'const targets = Array.flatMap(matches, (match) => Option.toArray(Option.fromNullishOr(match.groups?.target)));',
      errors: [ARRAY_ERROR],
      name: 'Array.flatMap with an expression-bodied callback that wraps a nullish value in an array',
    },
    {
      code: 'const targets = pipe(matches, Array.flatMap((match) => { return Option.toArray(Option.fromNullishOr(match.name)); }));',
      errors: [ARRAY_ERROR],
      name: 'Array.flatMap point-free in a pipe with a block-bodied callback',
    },
    {
      code: "import { Array as A, Option as O } from 'effect'; A.flatMap(matches, function (match) { return O.toArray(O.fromNullishOr(match.name)); });",
      errors: [ARRAY_ERROR],
      name: 'Array.flatMap of aliased imports with a function expression callback',
    },
  ],
  valid: [
    'const targets = Array.flatMapNullishOr(matches, (match) => match.name);',
    'const targets = Array.flatMap(matches, (match) => Option.toArray(Option.fromUndefinedOr(match.name)));',
    'const targets = Array.flatMap(matches, (match) => Option.toArray(parse(match)));',
    'const targets = Array.flatMap(matches, (match, index) => Option.toArray(Option.fromNullishOr(lookup(match, index))));',
    'const targets = Array.flatMap(matches, (...args) => Option.toArray(Option.fromNullishOr(lookup(args))));',
    'const targets = Array.flatMap(matches, function (match, index) { return Option.toArray(Option.fromNullishOr(lookup(match, index))); });',
    'const targets = Array.flatMap(matches, (match) => [...Option.toArray(Option.fromNullishOr(match.name)), match.id]);',
    'const targets = Array.map(matches, (match) => Option.toArray(Option.fromNullishOr(match.name)));',
    'const name = Option.flatMapNullishOr(found, (value) => value.name);',
    'const name = pipe(found, Option.flatMapNullishOr(read));',
    'const name = Option.flatMap(found, parse);',
    'const name = Option.flatMap(found, (value) => Option.some(value.name));',
    'const name = Option.flatMap(found, (value) => { const next = value.name; return Option.fromNullishOr(next).pipe(Option.map(trim)); });',
    'const name = Option.flatMap(Option.fromNullishOr(value.name), parse);',
    'const lifted = Option.fromNullishOr(value.name);',
    'const name = Array.flatMap(items, (item) => Option.fromNullishOr(item));',
    'const name = Option.flatMap(found, function (value) { log(value); return Option.fromNullishOr(value.name); });',
  ],
});
