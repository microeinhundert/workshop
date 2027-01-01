import { isDone } from '@microeinhundert/owner-dashboard-documents';

import { type Task, taskName } from '#src/features/tasks/model/task.ts';
import type { OwnerChange } from '#src/shared/model/owner-change.ts';
import { tickChange } from '#src/shared/model/tick-change.ts';

/**
 * Marks a task as done, or opens it again where it is.
 */
export const taskTick = (task: Task): OwnerChange => {
  const isTicked = !isDone(task);

  return tickChange({
    answer: `${isTicked ? 'Done' : 'Open again'}: ${taskName(task)}`,
    collection: 'tasks',
    fieldOf: (ticked) => {
      return {
        status: ticked ? 'done' : 'open',
      };
    },
    id: task.id,
    isTicked,
  });
};
