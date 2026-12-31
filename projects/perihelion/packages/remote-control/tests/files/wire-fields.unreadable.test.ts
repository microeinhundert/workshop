import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option, Schema, SchemaRepresentation } from 'effect';

import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { wireFields } from '#tests/helpers/wire-fields.ts';
import type { WireField } from '#tests/helpers/wire-leaves.ts';

/**
 * A command of one field, as the drift check reads the client's.
 */
const fieldsOf = (field: Schema.Top) => {
  return wireFields(
    'Probe',
    Schema.Struct({
      Value: field,
    }),
  );
};

/**
 * A number of the probe's field that no check bounds.
 */
const ANY_NUMBER: WireField = {
  isWhole: false,
  kind: 'number',
  mayBeOff: false,
  path: 'Probe.Command.Value',
  range: Option.none(),
};

describe('The client’s side of the drift check, where it cannot read a check', () => {
  it('names a check of a number that keeps no representation, which may bound it in a way the check cannot read', () => {
    const unread = Schema.Finite.check(
      Schema.makeFilter((value: number) => {
        return value < 5;
      }),
    );

    assert.deepStrictEqual(fieldsOf(unread), [
      ANY_NUMBER,
      {
        kind: 'unreadable',
        path: 'Probe.Command.Value',
        what: 'a check of a number with no representation',
      },
    ]);
  });

  it('names a check of a text that keeps no representation, beside the length the text’s other checks take', () => {
    const unread = Schema.String.check(
      Schema.isMaxLength(8),
      Schema.makeFilter((value: string) => {
        return value.length < 5;
      }),
    );

    assert.deepStrictEqual(fieldsOf(unread), [
      {
        kind: 'text',
        length: Option.some({
          highest: {
            exclusive: false,
            value: 8,
          },
          lowest: {
            exclusive: false,
            value: Number.NEGATIVE_INFINITY,
          },
        }),
        path: 'Probe.Command.Value',
      },
      {
        kind: 'unreadable',
        path: 'Probe.Command.Value',
        what: 'a check of a text with no representation',
      },
    ]);
  });

  it.each([
    {
      check: SchemaRepresentation.isMaxCodePointsReviver.id,
      field: Schema.String.check(Schema.isMaxCodePoints(8)),
      what: 'a text’s length in code points',
    },
    {
      check: SchemaRepresentation.isMultipleOfReviver.id,
      field: Schema.Finite.check(Schema.isMultipleOf(5)),
      what: 'the multiples a number takes',
    },
  ])('names a check it does not know, of $what', ({ check, field }) => {
    assert.deepStrictEqual(
      Array.last(fieldsOf(field)),
      Option.some<WireField>({
        kind: 'unreadable',
        path: 'Probe.Command.Value',
        what: `a check ${check}, which is not compared`,
      }),
    );
  });

  it('names a bounding check whose representation does not decode as that check’s', () => {
    const misread = Schema.Finite.check(
      Schema.makeFilter(Function.constTrue, {
        representation: {
          id: SchemaRepresentation.isBetweenReviver.id,
          payload: {
            minimum: 'zero',
          },
        },
      }),
    );

    assert.deepStrictEqual(fieldsOf(misread), [
      ANY_NUMBER,
      {
        kind: 'unreadable',
        path: 'Probe.Command.Value',
        what: `a check ${SchemaRepresentation.isBetweenReviver.id} whose representation does not decode`,
      },
    ]);
  });

  it('reads the object an optional field is written in as its field only where the object refuses every other key', () => {
    const lookalike = Schema.StructWithRest(
      Schema.Struct({
        Value: Schema.Finite,
      }),
      [Schema.Record(Schema.String, Schema.Finite)],
    );

    assert.deepStrictEqual(
      [fieldsOf(deskOptional('Value', Schema.Finite)), fieldsOf(lookalike)],
      [
        [ANY_NUMBER],
        [
          {
            kind: 'unreadable',
            path: 'Probe.Command.Value',
            what: 'an object with an index signature',
          },
          {
            isWhole: false,
            kind: 'number',
            mayBeOff: false,
            path: 'Probe.Command.Value.Value',
            range: Option.none(),
          },
        ],
      ],
    );
  });

  it('reads a union of numbers as each number, and the names of a union beside them as one set of names', () => {
    assert.deepStrictEqual(fieldsOf(Schema.Literals(['Wing', 2, 'Gaps'])), [
      {
        kind: 'literals',
        literals: ['Wing', 'Gaps'],
        path: 'Probe.Command.Value',
      },
      {
        isWhole: true,
        kind: 'number',
        mayBeOff: false,
        path: 'Probe.Command.Value',
        range: Option.some({
          highest: {
            exclusive: false,
            value: 2,
          },
          lowest: {
            exclusive: false,
            value: 2,
          },
        }),
      },
    ]);
  });
});
