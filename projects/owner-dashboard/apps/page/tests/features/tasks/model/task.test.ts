import { assert, describe, it } from '@effect/vitest';
import { DocumentIdSchema, TaskFieldsSchema } from '@microeinhundert/owner-dashboard-documents';
import { Array, Option, Schema } from 'effect';

import { taskGroups } from '#src/features/tasks/model/task-groups.ts';
import { taskTick } from '#src/features/tasks/model/task-tick.ts';
import { commandCount, type Task } from '#src/features/tasks/model/task.ts';

/**
 * Reads a stored task.
 */
const readTask = (id: string, stored: Schema.JsonObject): Task => {
  return {
    ...Option.getOrThrow(Schema.decodeOption(TaskFieldsSchema)(stored)),
    id: DocumentIdSchema.make(id),
  };
};

/**
 * The IDs of tasks, as they are stored.
 */
const idsOf = (tasks: readonly Task[]) => {
  return Array.map(tasks, ({ id }): string => {
    return id;
  });
};

/**
 * The time a change is saved at.
 */
const SAVED_AT = '2026-04-15T09:30:00.000Z';

describe('A task', () => {
  it('stands in its group and in its order, also where it comes after a session', () => {
    const { anytime, due, unplanned } = taskGroups([
      readTask('second', {
        group: 'now',
        order: 2,
      }),
      readTask('first', {
        group: 'now',
        order: 1,
        status: 'open',
      }),
      readTask('any', {
        group: 'any',
      }),
      readTask('unplanned', {
        group: 'later',
      }),
      readTask('misspelled', {
        group: 'nwo',
      }),
      readTask('groupless', {}),
      readTask('mapped', {
        after: 'a-session',
        group: 'later',
      }),
      readTask('finished', {
        group: 'now',
        status: 'done',
      }),
    ]);

    assert.deepStrictEqual(idsOf(due), ['first', 'second']);
    assert.deepStrictEqual(idsOf(anytime), ['any']);
    assert.deepStrictEqual(idsOf(unplanned), ['unplanned', 'misspelled', 'groupless', 'mapped']);
  });

  it('stands among the done ones by when it was done, and without a time after them, the last in order first', () => {
    const { done } = taskGroups([
      readTask('timeless-1', {
        order: 1,
        status: 'done',
      }),
      readTask('timeless-2', {
        order: 2,
        status: 'done',
      }),
      readTask('yesterday', {
        changedAt: '2026-04-14T09:00:00Z',
        order: 9,
        status: 'done',
      }),
      readTask('today', {
        changedAt: '2026-04-15T09:00:00Z',
        order: 3,
        status: 'done',
      }),
    ]);

    assert.deepStrictEqual(idsOf(done), ['today', 'yesterday', 'timeless-2', 'timeless-1']);
  });

  it('counts the commands of the steps that can be read', () => {
    const task = readTask('labels', {
      steps: [
        {
          code: ['one', 2, 'three'],
        },
        'no step',
        {
          code: ['four'],
          text: 'Then',
        },
      ],
    });

    assert.strictEqual(task.steps.length, 2);
    assert.strictEqual(commandCount(task), 3);
  });

  it.each([
    {
      answer: 'Done: Print the labels',
      now: 'done',
      stored: 'open',
      undone: 'open',
    },
    {
      answer: 'Open again: Print the labels',
      now: 'open',
      stored: 'done',
      undone: 'done',
    },
  ])('is stored as $now where it was $stored, and the undo stores the opposite', ({ answer, now, stored, undone }) => {
    const change = taskTick(
      readTask('labels', {
        status: stored,
        title: 'Print the labels',
      }),
    );

    assert.strictEqual(change.collection, 'tasks');
    assert.deepStrictEqual(change.answer, Option.some(answer));
    assert.deepStrictEqual(change.fieldsAt(SAVED_AT), {
      changedAt: SAVED_AT,
      status: now,
    });
    assert.deepStrictEqual(
      Option.map(change.undo, ({ fieldsAt }) => {
        return fieldsAt(SAVED_AT);
      }),
      Option.some({
        changedAt: SAVED_AT,
        status: undone,
      }),
    );
  });
});
