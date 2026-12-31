import type { DocumentId } from '@microeinhundert/owner-dashboard-documents';
import { Array, Option, Struct } from 'effect';

import type { Gate } from '#src/features/map/model/gate.ts';
import { isTicked, type Merge, mergeName } from '#src/features/merges/model/merge.ts';
import { isDone, type Task, taskName } from '#src/features/tasks/model/task.ts';
import { inOrder } from '#src/shared/model/in-order.ts';

/**
 * What only the owner does, and what of it waits for them now.
 */
interface OwnerWork {
  readonly dueMerges: readonly Merge[];
  readonly dueTasks: readonly Task[];
  readonly merges: readonly Merge[];
  readonly tasks: readonly Task[];
}

/**
 * The merge as it stands on the map, where it comes after a session.
 */
const mergeGate = (merge: Merge, dueIds: readonly DocumentId[]): Option.Option<Gate> => {
  const after = Option.filter(merge.after, () => {
    return !isTicked(merge);
  });

  return Option.map(after, (session) => {
    return {
      after: session,
      expected: merge.expected,
      holds: Option.none(),
      id: merge.id,
      isDue: Array.contains(dueIds, merge.id),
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
const taskGate = (task: Task, dueIds: readonly DocumentId[]): Option.Option<Gate> => {
  const after = Option.filter(task.after, () => {
    return !isDone(task);
  });

  return Option.map(after, (session) => {
    return {
      after: session,
      expected: task.expected,
      holds: task.holds,
      id: task.id,
      isDue: Array.contains(dueIds, task.id),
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
export const gatesOf = ({ dueMerges, dueTasks, merges, tasks }: OwnerWork): readonly Gate[] => {
  const dueMergeIds = Array.map(dueMerges, Struct.get('id'));
  const dueTaskIds = Array.map(dueTasks, Struct.get('id'));

  const taskGates = Array.map(inOrder(tasks), (task) => {
    return taskGate(task, dueTaskIds);
  });

  const mergeGates = Array.map(inOrder(merges), (merge) => {
    return mergeGate(merge, dueMergeIds);
  });

  return Array.getSomes([...taskGates, ...mergeGates]);
};
