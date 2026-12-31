import { assert, describe, it } from '@effect/vitest';
import { Array, Option, Schema, Struct } from 'effect';

import { gatesOf } from '#src/app/gates.ts';
import { MergeFieldsSchema } from '#src/features/merges/model/merge.ts';
import { TaskFieldsSchema } from '#src/features/tasks/model/task.ts';
import { DocumentIdSchema } from '#src/shared/model/document-store.ts';

/**
 * A merge as the page reads it.
 */
const merge = (id: string, fields: Schema.JsonObject) => {
  return Struct.assign(Option.getOrThrow(Schema.decodeOption(MergeFieldsSchema)(fields)), {
    id: DocumentIdSchema.make(id),
  });
};

/**
 * A task as the page reads it.
 */
const task = (id: string, fields: Schema.JsonObject) => {
  return Struct.assign(Option.getOrThrow(Schema.decodeOption(TaskFieldsSchema)(fields)), {
    id: DocumentIdSchema.make(id),
  });
};

describe('What stands behind a session', () => {
  it('is what the owner still has to do there, and says what is due', () => {
    const basket = merge('basket', {
      after: 'one',
      title: 'The basket',
    });

    const labels = task('basket', {
      after: 'one',
      title: 'Print the labels',
    });

    const gates = gatesOf({
      dueMerges: [basket],
      dueTasks: [],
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
