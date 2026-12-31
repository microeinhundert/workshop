import { isDone } from '@microeinhundert/owner-dashboard-documents';
import type { ReactElement } from 'react';

import { taskTick } from '#src/features/tasks/model/task-tick.ts';
import { type Task, taskName } from '#src/features/tasks/model/task.ts';
import { DueTaskDetails, TaskDetails, TaskSummary } from '#src/features/tasks/ui/task-details.tsx';
import type { OnOwnerChange } from '#src/shared/model/owner-change.ts';
import { Check } from '#src/shared/ui/check.tsx';
import { Entry } from '#src/shared/ui/entry.tsx';
import { FoldedEntry } from '#src/shared/ui/folded-entry.tsx';

/**
 * Props of a task in a list.
 */
interface TaskEntryProps {
  readonly onChange: OnOwnerChange;
  readonly task: Task;
}

/**
 * Props of {@link DueTask}.
 */
interface DueTaskProps extends TaskEntryProps {
  readonly level: 2 | 3;
}

/**
 * The box that marks a task as done.
 */
const TaskCheck = ({ onChange, task }: TaskEntryProps) => {
  const isChecked = isDone(task);

  return (
    <Check
      isChecked={isChecked}
      name={`${isChecked ? 'Reopen' : 'Mark done'}: ${taskName(task)}`}
      onPress={() => {
        onChange(taskTick(task));
      }}
    />
  );
};

/**
 * A task that is due.
 */
export const DueTask = ({ level, onChange, task }: DueTaskProps): ReactElement => {
  return (
    <Entry action={null} level={level} mark={<TaskCheck onChange={onChange} task={task} />} name={taskName(task)} state="open">
      <TaskSummary task={task} />
      <DueTaskDetails task={task} />
    </Entry>
  );
};

/**
 * A task that is not due, or done: it says its name alone, until it is opened.
 */
export const FoldedTask = ({ onChange, task }: TaskEntryProps): ReactElement => {
  return (
    <FoldedEntry mark={<TaskCheck onChange={onChange} task={task} />} name={taskName(task)} state={isDone(task) ? 'done' : 'open'}>
      <TaskSummary task={task} />
      <TaskDetails task={task} />
    </FoldedEntry>
  );
};
