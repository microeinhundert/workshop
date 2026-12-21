import { assert, describe, it } from '@effect/vitest';
import { Result, Schema, String } from 'effect';

import { firstRefusal, refusalOf } from '#src/app/cli/schema-flag.ts';

/**
 * A name whose check states only the message a person reads, no `expected`.
 */
const Named = Schema.String.check(
  Schema.makeFilter(String.isNonEmpty, {
    message: 'a name, never nothing',
  }),
);

describe('The sentence of a flag’s refusal', () => {
  it('is the message of a check that states only its message', () => {
    const refused = Result.flip(Schema.decodeResult(Named)(''));

    assert.deepStrictEqual(
      Result.map(refused, ({ issue }) => {
        return refusalOf(issue);
      }),
      Result.succeed('a name, never nothing'),
    );
  });

  it('names the part of the value by the key a path segment holds, as by a bare key', () => {
    const refusal = firstRefusal({
      issues: [
        {
          message: 'Expected 0 to 1',
          path: [
            {
              key: 'secondary',
            },
            'red',
          ],
        },
      ],
    });

    assert.strictEqual(refusal, 'Expected 0 to 1 for secondary red');
  });

  it('is the refusal’s message alone where it names no path, which the Standard Schema contract allows', () => {
    const refusal = firstRefusal({
      issues: [
        {
          message: 'Expected a number',
        },
      ],
    });

    assert.strictEqual(refusal, 'Expected a number');
  });

  it('asks for a valid value where a failure reports no refusal, which the Standard Schema contract allows', () => {
    assert.strictEqual(
      firstRefusal({
        issues: [],
      }),
      'Expected a valid value',
    );
  });
});
