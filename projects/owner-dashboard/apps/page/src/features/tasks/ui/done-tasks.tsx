import { Folded } from '@microeinhundert/flow-map/parts';
import { Array } from 'effect';
import type { ReactElement } from 'react';

import { taskGroups } from '#src/features/tasks/model/task-groups.ts';
import type { Task } from '#src/features/tasks/model/task.ts';
import { FoldedTask } from '#src/features/tasks/ui/task-entry.tsx';
import type { OnOwnerChange } from '#src/shared/model/owner-change.ts';
import { EntryList } from '#src/shared/ui/entry-list.tsx';

/**
 * Props of {@link DoneTasks}: all tasks, of which it shows those that are done.
 */
interface DoneTasksProps {
  readonly onChange: OnOwnerChange;
  readonly tasks: readonly Task[];
}

/**
 * What the owner has done, behind a press, or nothing where that is nothing yet.
 */
export const DoneTasks = ({ onChange, tasks }: DoneTasksProps): null | ReactElement => {
  const { done } = taskGroups(tasks);

  if (Array.isReadonlyArrayEmpty(done)) {
    return null;
  }

  return (
    <Folded label={`Steps you have done (${done.length})`}>
      <EntryList
        entries={Array.map(done, (task) => {
          return <FoldedTask key={task.id} onChange={onChange} task={task} />;
        })}
        isOrdered={false}
      />
    </Folded>
  );
};
