import { assert, describe, it } from '@effect/vitest';
import { Option, Schema } from 'effect';

import { readableItems, readableKey } from '#src/shared/model/readable.ts';

/**
 * A document with one key and one list.
 */
const DocumentSchema = Schema.Struct({
  names: readableItems(Schema.NonEmptyString),
  title: readableKey(Schema.NonEmptyString),
});

/**
 * Reads such a document.
 */
const readDocument = Schema.decodeUnknownOption(DocumentSchema);

describe('Readable fields', () => {
  it('reads a key and every item that can be read', () => {
    const read = readDocument({
      names: ['one', 2, '', 'three'],
      title: 'A title',
    });

    assert.deepStrictEqual(
      read,
      Option.some({
        names: ['one', 'three'],
        title: Option.some('A title'),
      }),
    );
  });

  it.each([
    {
      fields: {},
      what: 'missing',
    },
    {
      fields: {
        names: 4,
        title: 7,
      },
      what: 'of another type',
    },
    {
      fields: {
        names: null,
        title: null,
      },
      what: 'null',
    },
    {
      fields: {
        names: {},
        title: '',
      },
      what: 'empty',
    },
  ])('takes what is $what for absent', ({ fields }) => {
    assert.deepStrictEqual(
      readDocument(fields),
      Option.some({
        names: [],
        title: Option.none(),
      }),
    );
  });

  it.prop('never refuses a document for what its fields hold', [Schema.Unknown, Schema.Unknown], ([names, title]) => {
    return Option.isSome(
      readDocument({
        names,
        title,
      }),
    );
  });
});
