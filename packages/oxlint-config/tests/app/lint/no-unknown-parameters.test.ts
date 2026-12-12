import { assert, describe, it } from '@effect/vitest';

import { noUnknownParameters } from '#src/app/lint/no-unknown-parameters.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'unknownParameter',
};

describe('house/no-unknown-parameters', () => {
  it('types a value parsed as JSON but not yet decoded as Schema.Json, decoded with a module-scope decoder', () => {
    const message = messageOf(noUnknownParameters, 'unknownParameter');

    assert.include(message, '`Schema.Json`');
    assert.include(message, 'module-scope decoder');
  });

  ruleTester.run('house/no-unknown-parameters', noUnknownParameters, {
    invalid: [
      {
        code: 'function parse(value: Readonly<unknown>): void {}',
        errors: [ERROR],
        name: 'unknown inside Readonly',
      },
      {
        code: 'function parse(value: NonNullable<unknown>): void {}',
        errors: [ERROR],
        name: 'unknown inside NonNullable',
      },
      {
        code: 'type Input = string | unknown; function parse(value: Input): void {}',
        errors: [ERROR],
        name: 'a local alias containing unknown',
      },
      {
        code: 'function parse(value: unknown): void {}',
        errors: [ERROR],
      },
      {
        code: 'function parse(value: string | unknown): void {}',
        errors: [ERROR],
      },
      {
        code: 'function parse(value: string | (number | unknown)): void {}',
        errors: [ERROR],
      },
      {
        code: 'function isString(value: unknown, context: unknown): value is string { return true; }',
        errors: [
          {
            ...ERROR,
            data: {
              parameter: 'context',
            },
          },
        ],
      },
      {
        code: 'export function parse({ value }: unknown = {}): void {}',
        errors: [
          {
            ...ERROR,
            data: {
              parameter: '{ value }',
            },
          },
        ],
      },
      {
        code: "import { Effect } from 'effect'; const toFailure = (error: unknown): Failure => Failure.make(error); const run = Effect.try({ catch: toFailure, try: parse }); const again = toFailure(thrown);",
        errors: [
          {
            ...ERROR,
            data: {
              parameter: 'error',
            },
          },
        ],
        name: 'a named helper that also has a use other than as a catch handler',
      },
      {
        code: "import { Effect } from 'effect'; const toFailure = (error: unknown): Failure => Failure.make(error);",
        errors: [
          {
            ...ERROR,
            data: {
              parameter: 'error',
            },
          },
        ],
        name: 'a named helper that nothing uses as a catch handler',
      },
      {
        code: "import { Effect } from 'effect'; const run = Effect.try({ catch: (error: unknown) => Failure.make(error), try: parse }); const other = Other.try({ catch: (error: unknown) => Failure.make(error), try: parse });",
        errors: [
          {
            ...ERROR,
            data: {
              parameter: 'error',
            },
          },
        ],
        name: 'an inline catch of a try that is not Effect.try',
      },
      {
        code: "import { Effect } from 'effect'; const run = Effect.try({ catch: (error: unknown) => Failure.make(error), try: (input: unknown) => parse(input) });",
        errors: [
          {
            ...ERROR,
            data: {
              parameter: 'input',
            },
          },
        ],
        name: 'an unknown parameter of the try function, which is not the catch handler',
      },
      {
        code: 'promise.then((value: unknown) => value);',
        errors: [ERROR],
        name: 'the callback of a promise then, which is not a catch callback',
      },
      {
        code: 'promise.catch(recover, (error: unknown) => error);',
        errors: [ERROR],
        name: 'an unknown parameter of a function that is not the first argument of catch',
      },
      {
        code: 'effect.pipe(Effect.catch((error: unknown) => recover(error)));',
        errors: [ERROR],
        name: "the handler of Effect's catch, which receives the typed error",
      },
      {
        code: "import { Stream as S } from 'effect'; stream.pipe(S.catch((error: unknown) => recover(error)));",
        errors: [ERROR],
        name: "the handler of an aliased Stream's catch",
      },
    ],
    valid: [
      'promise.catch((error: unknown) => report(error));',
      'promise.catch((cause: unknown) => report(cause));',
      'promise.catch(function (reason: unknown) { return report(reason); });',
      'type Readonly<T> = { readonly value: T }; function parse(value: Readonly<unknown>): void {}',
      'function enrich(cause: unknown): void {}',
      'function enrich(cause: Error | unknown): void {}',
      'function isString(value: unknown): value is string { return true; }',
      'const isString = (value: unknown): value is string => true;',
      'function assertString(value: unknown): asserts value is string {}',
      'type Guard = (value: unknown) => value is string;',
      'declare function isString(value: unknown): value is string;',
      'type Guards = { isString(value: unknown): value is string };',
      'function parse(value: string | number): void {}',
      "import { Effect } from 'effect'; const run = Effect.try({ catch: (error: unknown) => Failure.make(error), try: parse });",
      "import { Effect } from 'effect'; const run = Effect.tryPromise({ catch: (error: unknown) => Failure.make(error), try: () => load() });",
      "import { Effect } from 'effect'; const toFailure = (error: unknown): Failure => Failure.make(error); const run = Effect.try({ catch: toFailure, try: parse });",
      "import { Effect } from 'effect'; function toFailure(error: unknown): Failure { return Failure.make(error); } const run = Effect.tryPromise({ catch: toFailure, try: () => load() }); const other = Effect.try({ catch: toFailure, try: parse });",
    ],
  });
});
