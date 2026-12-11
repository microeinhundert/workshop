import { assert, describe, it } from '@effect/vitest';

import { typeText } from '#src/shared/model/schema-reference.ts';

describe('typeText of alternatives', () => {
  it('writes a type that more than one alternative has once', () => {
    assert.strictEqual(
      typeText({
        items: {
          anyOf: [
            {
              properties: {
                use: {
                  type: 'string',
                },
              },
              type: 'object',
            },
            {
              properties: {
                run: {},
              },
              type: 'object',
            },
          ],
        },
        type: 'array',
      }),
      'object[]',
    );
    assert.strictEqual(
      typeText({
        anyOf: [
          {
            type: 'string',
          },
          {
            type: 'number',
          },
          {
            type: 'string',
          },
        ],
      }),
      'string | number',
    );
  });
});
