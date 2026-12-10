import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { alternatives, documentOf, itemsOf, keywordsOf, propertiesOf, recordValueOf, resolve, typeText, valueText } from '#src/shared/model/schema-reference.ts';

describe('the JSON Schema reading of a reference page', () => {
  it('reads the keywords of a JSON Schema and none for a value that is no object', () => {
    assert.deepStrictEqual(
      keywordsOf({
        description: 'A key.',
        type: 'string',
      }),
      {
        description: 'A key.',
        type: 'string',
      },
    );
    assert.deepStrictEqual(keywordsOf('string'), {});
    assert.deepStrictEqual(keywordsOf(null), {});
  });

  it('lists the alternatives of a node and of its alternatives, the node first', () => {
    const node = keywordsOf({
      anyOf: [
        { type: 'string' },
        {
          anyOf: [{ type: 'number' }, { type: 'boolean' }],
        },
      ],
    });

    const types = Array.map(alternatives(node), (each) => {
      return each.type;
    });

    assert.deepStrictEqual(types, [undefined, 'string', undefined, 'number', 'boolean']);
  });

  it('reads the properties, the value of a record and the elements of an array', () => {
    const node = keywordsOf({
      items: {
        type: 'string',
      },
      patternProperties: {
        '^.*$': {
          type: 'number',
        },
      },
      properties: {
        name: {
          type: 'string',
        },
      },
    });

    assert.deepStrictEqual(propertiesOf(node), {
      name: {
        type: 'string',
      },
    });
    assert.deepStrictEqual(
      recordValueOf(node),
      Option.some({
        type: 'number',
      }),
    );
    assert.deepStrictEqual(
      itemsOf(node),
      Option.some({
        type: 'string',
      }),
    );
    assert.deepStrictEqual(recordValueOf({}), Option.none());
    assert.deepStrictEqual(itemsOf({}), Option.none());
  });

  it('follows a reference to the definition it names and notes the definitions followed', () => {
    const document = documentOf({
      $defs: {
        Level: {
          description: 'A level.',
          enum: ['low', 'high'],
        },
      },
    });

    assert.deepStrictEqual(
      resolve(
        {
          $ref: '#/$defs/Level',
        },
        document,
        [],
      ),
      Option.some({
        followed: ['Level'],
        keywords: {
          description: 'A level.',
          enum: ['low', 'high'],
        },
      }),
    );
    assert.deepStrictEqual(
      resolve(
        {
          type: 'string',
        },
        document,
        ['Level'],
      ),
      Option.some({
        followed: ['Level'],
        keywords: {
          type: 'string',
        },
      }),
    );
  });

  it('ends at a reference it already followed, at one to no definition and at one to anything but a definition', () => {
    const document = documentOf({
      $defs: {
        Loop: {
          $ref: '#/$defs/Loop',
        },
      },
    });

    assert.isTrue(
      Option.isNone(
        resolve(
          {
            $ref: '#/$defs/Loop',
          },
          document,
          [],
        ),
      ),
    );
    assert.isTrue(
      Option.isNone(
        resolve(
          {
            $ref: '#/$defs/Missing',
          },
          document,
          [],
        ),
      ),
    );
    assert.isTrue(
      Option.isNone(
        resolve(
          {
            $ref: '#/properties/a',
          },
          document,
          [],
        ),
      ),
    );
  });

  it('writes literals, alternatives, references and JSON types in TypeScript’s words', () => {
    assert.strictEqual(
      typeText({
        enum: ['a', 1, null],
      }),
      '"a" | 1 | null',
    );
    assert.strictEqual(
      typeText({
        anyOf: [{ type: 'string' }, { type: 'number' }],
      }),
      'string | number',
    );
    assert.strictEqual(
      typeText({
        oneOf: [{ type: 'string' }, { type: 'null' }],
      }),
      'string | null',
    );
    assert.strictEqual(
      typeText({
        $ref: '#/$defs/Policy',
      }),
      'Policy',
    );
    assert.strictEqual(
      typeText({
        $ref: '#/$defs/Caf%C3%A9~1Bar',
      }),
      'Café/Bar',
    );
    assert.strictEqual(
      typeText({
        type: ['string', 'null'],
      }),
      'string | null',
    );
    assert.strictEqual(typeText({}), 'any');
    assert.strictEqual(
      typeText({
        type: 'boolean',
      }),
      'boolean',
    );
  });

  it('writes an array with [] around alternatives in parentheses, and a record as Record<string, …>', () => {
    assert.strictEqual(
      typeText({
        items: {
          type: 'string',
        },
        type: 'array',
      }),
      'string[]',
    );
    assert.strictEqual(
      typeText({
        items: {
          enum: ['a', 'b'],
        },
        type: 'array',
      }),
      '("a" | "b")[]',
    );
    assert.strictEqual(
      typeText({
        type: 'array',
      }),
      'any[]',
    );
    assert.strictEqual(
      typeText({
        patternProperties: {
          '^.*$': {
            type: 'string',
          },
        },
        type: 'object',
      }),
      'Record<string, string>',
    );
    assert.strictEqual(
      typeText({
        type: 'object',
      }),
      'object',
    );
  });

  it('writes a JSON value as compact text', () => {
    assert.strictEqual(
      valueText({
        key: [1, 'b'],
      }),
      '{"key":[1,"b"]}',
    );
  });
});
