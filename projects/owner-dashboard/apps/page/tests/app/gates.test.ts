import { assert, describe, it } from '@effect/vitest';
import { Array, Struct } from 'effect';

import { gatesOf } from '#src/app/gates.ts';
import { documentsIn } from '#tests/helpers/read-document.ts';

/**
 * A merge as the page reads it.
 */
const merge = documentsIn('merges');

/**
 * A task as the page reads it.
 */
const task = documentsIn('tasks');

describe('What stands behind a session', () => {
  it('is what the owner still has to do there, and says what is due', () => {
    const basket = merge('basket', {
      after: 'one',
      state: 'ready',
      title: 'The basket',
    });

    const labels = task('basket', {
      after: 'one',
      title: 'Print the labels',
    });

    const gates = gatesOf({
      merges: [
        basket,
        merge('ticked', {
          after: 'one',
          ticked: true,
        }),
        merge('free', {}),
      ],
      tasks: [
        labels,
        task('done', {
          after: 'one',
          status: 'done',
        }),
        task('free', {}),
      ],
    });

    assert.deepStrictEqual(Array.map(gates, Struct.pick(['isDue', 'kind', 'title'])), [
      {
        isDue: false,
        kind: 'task',
        title: 'Print the labels',
      },
      {
        isDue: true,
        kind: 'merge',
        title: 'Merge: The basket',
      },
    ]);
  });
});
