import { assert, describe, it } from '@effect/vitest';
import { documentOf } from '@microeinhundert/docs/shared/model/schema-reference.ts';
import type { Schema } from 'effect';

import { exampleValue } from '#src/shared/model/reference/example-value.ts';
import { OPTIONS, TAGGED, TREE } from '#tests/helpers/json-schema-fixtures.ts';

/**
 * An example of a JSON Schema, built in its own document.
 */
const exampleOf = (schema: Schema.Json) => {
  return exampleValue(schema, documentOf(schema));
};

describe('exampleValue', () => {
  it('takes the first of the examples, a record keyed as its example is with a value of its values, and a bound in place of the sentinel', () => {
    assert.deepStrictEqual(exampleOf(OPTIONS), {
      count: 1,
      labels: {
        urgent: 'red',
      },
      name: 'lint',
      size: 1,
    });
  });

  it('builds the first alternative of a union and leaves out a property no value may have', () => {
    assert.deepStrictEqual(exampleOf(TAGGED), {
      kind: 'Allow',
    });
  });

  it('ends a recursive definition at the reference it already followed, with an empty object', () => {
    assert.deepStrictEqual(exampleOf(TREE), {
      children: [{}],
      label: 'text',
    });
  });
});
