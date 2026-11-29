import { assert, describe, it } from '@effect/vitest';

import { answerAlways, answerNext, forgetCalls, recordedCalls, scriptedOperation } from '#src/shared/lib/scripted-operation.ts';

/**
 * An operation that doubles its number unless a test scripts another answer.
 */
const doubling = () => {
  return scriptedOperation((value: number) => {
    return value * 2;
  });
};

describe('Scripted operations', () => {
  it('answers with the usual answer and records every call', () => {
    const operation = doubling();

    assert.deepStrictEqual([operation.run(1), operation.run(2)], [2, 4]);
    assert.deepStrictEqual(recordedCalls(operation), [[1], [2]]);
  });

  it('gives each scripted next answer once, in order, before the usual one', () => {
    const operation = doubling();
    answerNext(operation, () => {
      return -1;
    });
    answerNext(operation, (value) => {
      return value + 100;
    });

    assert.deepStrictEqual([operation.run(1), operation.run(1), operation.run(1)], [-1, 101, 2]);
  });

  it('replaces the usual answer and forgets the calls made so far', () => {
    const operation = doubling();
    operation.run(1);
    forgetCalls(operation);
    answerAlways(operation, (value) => {
      return value;
    });

    assert.deepStrictEqual([operation.run(7), operation.run(8)], [7, 8]);
    assert.deepStrictEqual(recordedCalls(operation), [[7], [8]]);
  });
});
