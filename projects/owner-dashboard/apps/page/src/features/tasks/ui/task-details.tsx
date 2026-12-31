import { Array, Function, Match, Option } from 'effect';
import type { ReactElement } from 'react';

import { commandCount, isDone, type Task } from '#src/features/tasks/model/task.ts';
import { keyed } from '#src/shared/model/keyed.ts';
import { CopyableCode } from '#src/shared/ui/copyable-code.tsx';
import { Detail } from '#src/shared/ui/detail.tsx';
import { Folded } from '#src/shared/ui/folded.tsx';
import { ReferenceList } from '#src/shared/ui/reference-list.tsx';

import '#src/features/tasks/ui/task-details.css';

/**
 * Props of the parts of a task.
 */
interface TaskProps {
  readonly task: Task;
}

/**
 * What a step says: its sentence, or its commands where it has none.
 */
const stepWords = ({ code, text }: Task['steps'][number]) => {
  return Option.getOrElse(text, () => {
    return Array.join(code, '\n');
  });
};

/**
 * The steps with their commands.
 */
const TaskSteps = ({ steps }: Pick<Task, 'steps'>) => {
  return (
    <ol className="task-steps">
      {Array.map(keyed(steps, stepWords), ({ item: { code, text }, key }) => {
        return (
          <li key={key}>
            {Option.getOrNull(text)}
            {Array.map(keyed(code, Function.identity), (command) => {
              return <CopyableCode code={command.item} key={command.key} />;
            })}
          </li>
        );
      })}
    </ol>
  );
};

/**
 * What is seen of a task at once: what it waits for, what waits for it, and why it is there.
 */
export const TaskSummary = ({ task }: TaskProps): ReactElement => {
  const { holds, waits, why } = task;

  const sentences = Array.getSomes([
    Option.map(waits, (what) => {
      return `Waits for: ${what}.`;
    }),
    Option.map(holds, (what) => {
      return `Until then this stands still: ${what}.`;
    }),
  ]);

  return (
    <>
      {!isDone(task) && Array.isReadonlyArrayNonEmpty(sentences) && <Detail>{Array.join(sentences, ' ')}</Detail>}
      {Option.isSome(why) && <Detail>{why.value}</Detail>}
    </>
  );
};

/**
 * What is seen of a task when it is opened. Once it is done, nobody needs its steps any more.
 */
export const TaskDetails = ({ task }: TaskProps): ReactElement => {
  const { links, more, note, steps } = task;
  const isOpen = !isDone(task);

  return (
    <>
      {Option.isSome(more) && <Detail>{more.value}</Detail>}
      {isOpen && Option.isSome(note) && <Detail>{note.value}</Detail>}
      {isOpen && Array.isReadonlyArrayNonEmpty(steps) && <TaskSteps steps={steps} />}
      <ReferenceList lead={Option.none()} references={links} />
    </>
  );
};

/**
 * What the press on a due task says that it shows.
 */
const detailsLabel = (task: Task) => {
  return Match.value(commandCount(task)).pipe(
    Match.when(0, Function.constant('Show more')),
    Match.when(1, Function.constant('Show the command')),
    Match.orElse((count) => {
      return `Show the ${count} commands`;
    }),
  );
};

/**
 * The details of a due task, behind a press where they have much to say.
 */
export const DueTaskDetails = ({ task }: TaskProps): ReactElement => {
  if (commandCount(task) === 0 && Option.isNone(task.more)) {
    return <TaskDetails task={task} />;
  }

  return (
    <Folded label={detailsLabel(task)}>
      <TaskDetails task={task} />
    </Folded>
  );
};
