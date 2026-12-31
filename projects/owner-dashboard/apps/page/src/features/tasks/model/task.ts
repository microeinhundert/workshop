import { isDone, type TaskFieldsSchema } from '@microeinhundert/owner-dashboard-documents';
import { Array, Function, Option } from 'effect';

import type { ReadDocument } from '#src/shared/model/document-store.ts';

/**
 * What only the owner can do beside a merge.
 */
export type Task = ReadDocument<typeof TaskFieldsSchema.Type>;

/**
 * What a task is called.
 */
export const taskName = ({ title }: Task): string => {
  return Option.getOrElse(title, Function.constant('A step without a title'));
};

/**
 * How many commands its steps hold.
 */
export const commandCount = ({ steps }: Task): number => {
  return Array.flatMap(steps, ({ code }) => {
    return code;
  }).length;
};

/**
 * Whether it waits for the owner now.
 */
export const isTaskDue = (task: Task): boolean => {
  return !isDone(task) && Option.contains(task.group, 'now');
};
