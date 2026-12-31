import { Array, Filter, Option, Struct } from 'effect';

import { isDone, type Task } from '#src/features/tasks/model/task.ts';
import { inOrder } from '#src/shared/model/in-order.ts';
import { newestFirst } from '#src/shared/model/newest-first.ts';

/**
 * The tasks as they stand apart on the page.
 */
interface TaskGroups {
  readonly anytime: readonly Task[];
  readonly done: readonly Task[];
  readonly due: readonly Task[];
  readonly unplanned: readonly Task[];
}

/**
 * Whether a group is one of those the owner can work through now.
 */
const isPlanned = (group: string): boolean => {
  return group === 'now' || group === 'any';
};

/**
 * Sorts the tasks into what waits for the owner now, what they can do at any time, what nobody has planned yet, and
 * what is done, the last one first. A later one that comes after a session is in no group: its place is on the map.
 * One whose group cannot be read counts as not planned, so that it is never lost from sight.
 */
export const taskGroups = (tasks: readonly Task[]): TaskGroups => {
  const [done, open] = Array.partition(inOrder(tasks), Filter.fromPredicate(isDone));

  /**
   * The open ones of a group, as it is stored.
   */
  const openIn = (name: string) => {
    return Array.filter(open, ({ group }) => {
      return Option.contains(group, name);
    });
  };

  return {
    anytime: openIn('any'),
    // Of those without a time, the last in order was the last one done.
    done: newestFirst(Array.reverse(done), Struct.get('changedAt')),
    due: openIn('now'),
    unplanned: Array.filter(open, ({ after, group }) => {
      return Option.isNone(after) && !Option.exists(group, isPlanned);
    }),
  };
};
