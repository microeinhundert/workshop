import { isDone } from '@microeinhundert/owner-dashboard-documents';
import { Array, Option } from 'effect';

import type { Gate } from '#src/features/map/model/gate.ts';
import { isMergeDue, isOver, type Merge, mergeName } from '#src/features/merges/model/merge.ts';
import { isTaskDue, type Task, taskName } from '#src/features/tasks/model/task.ts';
import { inOrder } from '#src/shared/model/in-order.ts';

/**
 * What only the owner does.
 */
interface OwnerWork {
  readonly merges: readonly Merge[];
  readonly tasks: readonly Task[];
}

/**
 * The merge as it stands on the map, where it comes after a session.
 */
const mergeGate = (merge: Merge): Option.Option<Gate> => {
  const after = Option.filter(merge.after, () => {
    return !isOver(merge);
  });

  return Option.map(after, (session) => {
    return {
      after: session,
      expected: merge.expected,
      holds: Option.none(),
      id: merge.id,
      isDue: isMergeDue(merge),
      kind: 'merge',
      references: Option.toArray(merge.pullRequest),
      title: `Merge: ${mergeName(merge)}`,
      waits: merge.waits,
      why: merge.why,
    };
  });
};

/**
 * The task as it stands on the map, where it comes after a session.
 */
const taskGate = (task: Task): Option.Option<Gate> => {
  const after = Option.filter(task.after, () => {
    return !isDone(task);
  });

  return Option.map(after, (session) => {
    return {
      after: session,
      expected: task.expected,
      holds: task.holds,
      id: task.id,
      isDue: isTaskDue(task),
      kind: 'task',
      references: task.links,
      title: taskName(task),
      waits: task.waits,
      why: task.why,
    };
  });
};

/**
 * What the owner still has to do behind a session, the tasks first.
 */
export const gatesOf = ({ merges, tasks }: OwnerWork): readonly Gate[] => {
  return Array.getSomes([...Array.map(inOrder(tasks), taskGate), ...Array.map(inOrder(merges), mergeGate)]);
};
