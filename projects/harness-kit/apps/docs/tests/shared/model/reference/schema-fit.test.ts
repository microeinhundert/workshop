import { assert, describe, it } from '@effect/vitest';
import { documentOf } from '@microeinhundert/docs/shared/model/schema-reference.ts';

import { undescribedProperties } from '#src/shared/model/reference/schema-fit.ts';
import { OPTIONS, TAGGED } from '#tests/helpers/json-schema-fixtures.ts';

describe('undescribedProperties', () => {
  it('names the listed properties without a description, a tag and a record key left out', () => {
    assert.deepStrictEqual(
      undescribedProperties(
        {
          labels: {
            urgent: 'red',
          },
          name: 'lint',
          size: 2,
        },
        OPTIONS,
        documentOf(OPTIONS),
      ),
      ['.labels', '.size'],
    );
    assert.deepStrictEqual(
      undescribedProperties(
        {
          kind: 'Deny',
          reason: 'No.',
        },
        TAGGED,
        documentOf(TAGGED),
      ),
      [],
    );
  });
});
