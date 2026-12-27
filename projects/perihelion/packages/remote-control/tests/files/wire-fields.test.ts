import { assert, describe, it } from '@effect/vitest';
import { Option, Schema } from 'effect';

import { upToLength } from '#src/shared/model/measure-range.ts';
import { mergedFields } from '#tests/helpers/merged-fields.ts';
import { wireFields } from '#tests/helpers/wire-fields.ts';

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

describe('The client’s side of the drift check', () => {
  it('reads every bounding check of a number, the tightest end winning', () => {
    const narrowed = Schema.Finite.check(
      Schema.isBetween({
        maximum: 8,
        minimum: 0,
      }),
      Schema.isLessThanOrEqualTo(4),
      Schema.isGreaterThanOrEqualTo(1),
    );

    assert.deepStrictEqual(fieldsOf(narrowed), [
      {
        isWhole: false,
        kind: 'number',
        mayBeOff: false,
        path: 'Probe.Command.Value',
        range: Option.some({
          highest: {
            exclusive: false,
            value: 4,
          },
          lowest: {
            exclusive: false,
            value: 1,
          },
        }),
      },
    ]);
  });

  it('reads an end a check leaves out, isGreaterThan and isLessThan, and isBetween’s, as excluded', () => {
    const open = Schema.Finite.check(Schema.isGreaterThan(0), Schema.isLessThan(1));

    const between = Schema.Finite.check(
      Schema.isBetween({
        exclusiveMaximum: true,
        maximum: 1,
        minimum: 0,
      }),
    );

    assert.deepStrictEqual(
      [fieldsOf(open), fieldsOf(between)],
      [
        [
          {
            isWhole: false,
            kind: 'number',
            mayBeOff: false,
            path: 'Probe.Command.Value',
            range: Option.some({
              highest: {
                exclusive: true,
                value: 1,
              },
              lowest: {
                exclusive: true,
                value: 0,
              },
            }),
          },
        ],
        [
          {
            isWhole: false,
            kind: 'number',
            mayBeOff: false,
            path: 'Probe.Command.Value',
            range: Option.some({
              highest: {
                exclusive: true,
                value: 1,
              },
              lowest: {
                exclusive: false,
                value: 0,
              },
            }),
          },
        ],
      ],
    );
  });

  it('reads the elements of a tuple by their index, a number with no bounding check as any number, and a text with how many characters its checks take', () => {
    assert.deepStrictEqual(fieldsOf(Schema.Tuple([Schema.Finite, Schema.String, Schema.String.check(upToLength(16), Schema.isMaxLength(8))])), [
      {
        isWhole: false,
        kind: 'number',
        mayBeOff: false,
        path: 'Probe.Command.Value[0]',
        range: Option.none(),
      },
      {
        kind: 'text',
        length: Option.none(),
        path: 'Probe.Command.Value[1]',
      },
      {
        kind: 'text',
        length: Option.some({
          highest: {
            exclusive: false,
            value: 8,
          },
          lowest: {
            exclusive: false,
            value: 1,
          },
        }),
        path: 'Probe.Command.Value[2]',
      },
    ]);
  });

  it('reads a number that refuses a fraction as whole, its range checks beside it', () => {
    const whole = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

    assert.deepStrictEqual(fieldsOf(whole), [
      {
        isWhole: true,
        kind: 'number',
        mayBeOff: false,
        path: 'Probe.Command.Value',
        range: Option.some({
          highest: {
            exclusive: false,
            value: Number.POSITIVE_INFINITY,
          },
          lowest: {
            exclusive: false,
            value: 0,
          },
        }),
      },
    ]);
  });

  it('reads 0 beside a range as one number that may be off', () => {
    const cycle = Schema.Union([Schema.Literal(0), Schema.Finite.check(Schema.isGreaterThanOrEqualTo(2), Schema.isLessThanOrEqualTo(24))]);

    assert.deepStrictEqual(fieldsOf(cycle), [
      {
        isWhole: false,
        kind: 'number',
        mayBeOff: true,
        path: 'Probe.Command.Value',
        range: Option.some({
          highest: {
            exclusive: false,
            value: 24,
          },
          lowest: {
            exclusive: false,
            value: 2,
          },
        }),
      },
    ]);
  });

  it('merges the forms of a field that a choice has more than once into one that takes what any of them takes', () => {
    const choice = Schema.Union([
      Schema.Struct({
        Kind: Schema.Literal('Twirl'),
        Size: Schema.Finite.check(Schema.isGreaterThan(2), Schema.isLessThanOrEqualTo(4)),
      }),
      Schema.Struct({
        Kind: Schema.Literal('Echo'),
        Size: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(2), Schema.isLessThanOrEqualTo(3)),
      }),
    ]);

    assert.deepStrictEqual(mergedFields(fieldsOf(choice)), [
      {
        kind: 'literals',
        literals: ['Twirl', 'Echo'],
        path: 'Probe.Command.Value.Kind',
      },
      {
        isWhole: false,
        kind: 'number',
        mayBeOff: false,
        path: 'Probe.Command.Value.Size',
        range: Option.some({
          highest: {
            exclusive: false,
            value: 4,
          },
          lowest: {
            exclusive: false,
            value: 2,
          },
        }),
      },
    ]);
  });

  it('names a node that could hold a number it cannot read, where it would otherwise read nothing', () => {
    assert.deepStrictEqual(
      [fieldsOf(Schema.Unknown), fieldsOf(Schema.Record(Schema.String, Schema.Finite)), fieldsOf(Schema.Date)],
      [
        [
          {
            kind: 'unreadable',
            path: 'Probe.Command.Value',
            what: 'Unknown',
          },
        ],
        [
          {
            kind: 'unreadable',
            path: 'Probe.Command.Value',
            what: 'an object with an index signature',
          },
        ],
        [
          {
            kind: 'unreadable',
            path: 'Probe.Command.Value',
            what: 'Declaration',
          },
        ],
      ],
    );
  });
});
