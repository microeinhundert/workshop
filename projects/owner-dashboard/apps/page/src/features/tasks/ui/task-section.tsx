import { Detail } from '@microeinhundert/flow-map/parts';
import type { DocumentId } from '@microeinhundert/owner-dashboard-documents';
import { Array, Option } from 'effect';
import type { ReactElement } from 'react';

import { taskGroups } from '#src/features/tasks/model/task-groups.ts';
import type { Task } from '#src/features/tasks/model/task.ts';
import { DueTask, FoldedTask } from '#src/features/tasks/ui/task-entry.tsx';
import { type Collection, documentsOf } from '#src/shared/model/collection.ts';
import type { OnOwnerChange } from '#src/shared/model/owner-change.ts';
import { EmptyNotice } from '#src/shared/ui/empty-notice.tsx';
import { EntryList, TitledEntryList } from '#src/shared/ui/entry-list.tsx';
import { Section } from '#src/shared/ui/section.tsx';

/**
 * Props of {@link TaskSection}: what only the owner can do.
 */
interface TaskSectionProps {
  /**
   * The task that stands at the top of the page, and so not here.
   */
  readonly elsewhere: Option.Option<DocumentId>;
  readonly onChange: OnOwnerChange;
  /**
   * The tasks that stand on the map. One of them that is not planned yet stands only there.
   */
  readonly onMap: readonly DocumentId[];
  readonly tasks: Collection<Task>;
}

/**
 * What waits for the owner now, or word that nothing does.
 */
const DueTasks = ({ elsewhere, onChange, tasks }: Omit<TaskSectionProps, 'onMap'>) => {
  const { due } = taskGroups(documentsOf(tasks));

  if (Array.isReadonlyArrayEmpty(due)) {
    return <EmptyNotice collection={tasks} text="I notify you when there is something new." title="All done" />;
  }

  const others = Array.filter(due, ({ id }) => {
    return !Option.contains(elsewhere, id);
  });

  if (Array.isReadonlyArrayEmpty(others)) {
    return <Detail>The next one stands at the top of the page.</Detail>;
  }

  return (
    <EntryList
      entries={Array.map(others, (task) => {
        return <DueTask level={3} key={task.id} onChange={onChange} task={task} />;
      })}
      isOrdered={false}
    />
  );
};

/**
 * What only the owner can do beside a merge: what is due, what can be done at any time, and what is not planned yet.
 */
export const TaskSection = ({ elsewhere, onChange, onMap, tasks }: TaskSectionProps): ReactElement => {
  const { anytime, unplanned } = taskGroups(documentsOf(tasks));

  const unmapped = Array.filter(unplanned, ({ id }) => {
    return !Array.contains(onMap, id);
  });

  /**
   * A task that is not due.
   */
  const folded = (task: Task) => {
    return <FoldedTask key={task.id} onChange={onChange} task={task} />;
  };

  return (
    <Section anchor="tasks" lead={Option.none()} title="Do">
      <DueTasks elsewhere={elsewhere} onChange={onChange} tasks={tasks} />
      <TitledEntryList entries={Array.map(anytime, folded)} isOrdered={false} title="Whenever you like" />
      <TitledEntryList entries={Array.map(unmapped, folded)} isOrdered={false} title="Not planned yet" />
    </Section>
  );
};
