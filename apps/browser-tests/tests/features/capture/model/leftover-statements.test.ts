import { assert, describe, it } from '@effect/vitest';
import { Function, Option, pipe, Result, String } from 'effect';

import { requireLeftoverStatements } from '#src/features/capture/model/leftover-statements.ts';

/**
 * A call whose first line is longer than the 100 characters shown.
 */
const LONG_CALL = `register("${pipe('a', String.repeat(120))}");\n`;

/**
 * How {@link LONG_CALL} is shown: its first 100 characters and a mark that it goes on.
 */
const SHOWN_LONG_CALL = `register("${pipe('a', String.repeat(90))} …`;

describe('Leftover statements', () => {
  it('names each expression statement by the module its line starts in, and by the chunk where no module wrote it', () => {
    const leftovers = requireLeftoverStatements({
      code: 'var used = 1;\nregister(used);\nexport { used };\nlate();\n',
      fileName: 'shared.js',
      lineModules: [Option.some('tables.ts'), Option.some('tables.ts'), Option.none()],
    });

    assert.deepStrictEqual(
      leftovers,
      Result.succeed([
        {
          module: 'tables.ts',
          statement: 'register(used);',
        },
        {
          module: 'shared.js',
          statement: 'late();',
        },
      ]),
    );
  });

  it('cuts a long first line to 100 characters', () => {
    const leftovers = requireLeftoverStatements({
      code: LONG_CALL,
      fileName: 'shared.js',
      lineModules: [Option.some('tables.ts')],
    });

    assert.deepStrictEqual(
      leftovers,
      Result.succeed([
        {
          module: 'tables.ts',
          statement: SHOWN_LONG_CALL,
        },
      ]),
    );
  });

  it('fails naming the chunk when its code does not parse, instead of listing what it could read', () => {
    const leftovers = requireLeftoverStatements({
      code: 'register(1);\nregister((;\n',
      fileName: 'shared-abc.js',
      lineModules: [],
    });

    const message = Result.match(leftovers, {
      onFailure: (failure) => {
        return failure.message;
      },
      onSuccess: Function.constant('listed'),
    });

    assert.strictEqual(message, 'bundle-leftovers could not parse the chunk shared-abc.js of the browser bundle.');
  });
});
