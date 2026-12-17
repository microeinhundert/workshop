import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { arrayOf, entriesOf, isStringOrStrings, objectOf, stringOf, typeName } from '#src/features/claude/model/claude-json.ts';

describe('Claude JSON helpers', () => {
  it('reads a value only as its own JSON type', () => {
    assert.deepStrictEqual(stringOf('a'), Option.some('a'));
    assert.isTrue(Option.isNone(stringOf(1)));
    assert.deepStrictEqual(
      objectOf({
        alpha: 1,
      }),
      Option.some({
        alpha: 1,
      }),
    );
    assert.isTrue(Option.isNone(objectOf([])));
    assert.isTrue(Option.isNone(objectOf(null)));
    assert.deepStrictEqual(arrayOf([1]), Option.some([1]));
    assert.isTrue(Option.isNone(arrayOf({})));
  });

  it('takes a string or an array of strings as a list of names', () => {
    assert.isTrue(isStringOrStrings('./a'));
    assert.isTrue(isStringOrStrings(['./a', './b']));
    assert.isTrue(isStringOrStrings([]));
    assert.isFalse(isStringOrStrings(['./a', 1]));
    assert.isFalse(isStringOrStrings({}));
    assert.isFalse(isStringOrStrings(1));
  });

  it('names the type of a JSON value', () => {
    assert.strictEqual(typeName(null), 'null');
    assert.strictEqual(typeName([]), 'array');
    assert.strictEqual(typeName('a'), 'string');
    assert.strictEqual(typeName(1), 'number');
    assert.strictEqual(typeName(true), 'boolean');
    assert.strictEqual(typeName({}), 'object');
  });

  it('lists the entries of an object', () => {
    assert.deepStrictEqual(
      entriesOf({
        alpha: 1,
        beta: 'x',
      }),
      [
        ['alpha', 1],
        ['beta', 'x'],
      ],
    );
  });
});
