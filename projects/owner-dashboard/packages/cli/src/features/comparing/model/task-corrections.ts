import { type DocumentId, isDone, TaskFieldsSchema } from '@microeinhundert/owner-dashboard-documents';
import { Array, HashMap, Option, Predicate, Schema } from 'effect';

import { type Correction, toLookAt } from '#src/features/comparing/model/correction.ts';
import { type GithubState, isOpen } from '#src/features/comparing/model/github-record.ts';
import type { SavedDocument } from '#src/features/comparing/model/saved-documents.ts';
import { documentPath } from '#src/shared/model/document-path.ts';

/**
 * Reads a task as the page does.
 */
const readTask = Schema.decodeOption(TaskFieldsSchema);

/**
 * An open task with the numbers it links to.
 */
interface OpenTask {
  readonly id: DocumentId;
  readonly numbers: readonly number[];
}

/**
 * The tasks that the owner has not done, where they link to anything.
 */
const openTasks = (tasks: readonly SavedDocument[]): readonly OpenTask[] => {
  const open = Array.map(tasks, ({ data, id }) => {
    return Option.flatMap(readTask(data), (read) => {
      const task: OpenTask = {
        id,
        numbers: Array.map(read.links, ({ number }) => {
          return number;
        }),
      };

      return Option.liftPredicate(task, ({ numbers }) => {
        return !isDone(read) && Array.isReadonlyArrayNonEmpty(numbers);
      });
    });
  });

  return Array.getSomes(open);
};

/**
 * The tasks for which nothing they link to is open any more. Only a
 * session can tell whether the owner still has something to do there.
 */
export const taskCorrections = (tasks: readonly SavedDocument[], { records }: GithubState): readonly Correction[] => {
  const settled = Array.filter(openTasks(tasks), ({ numbers }) => {
    return Array.every(numbers, (number) => {
      return Option.exists(HashMap.get(records, number), Predicate.not(isOpen));
    });
  });

  return Array.map(settled, ({ id }) => {
    return toLookAt(`Everything that ${documentPath('tasks', id)} links to is closed, and the page still asks for it. Take it from the page if it is done.`);
  });
};

/**
 * The numbers GitHub is asked about for the tasks.
 */
export const taskNumbers = (tasks: readonly SavedDocument[]): readonly number[] => {
  return Array.flatMap(openTasks(tasks), ({ numbers }) => {
    return numbers;
  });
};
