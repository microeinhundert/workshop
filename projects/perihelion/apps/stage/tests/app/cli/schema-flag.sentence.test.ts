import { assert, describe, it } from '@effect/vitest';
import { Result, Schema, String } from 'effect';

import { refusalOf } from '#src/app/cli/schema-flag.ts';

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
});
