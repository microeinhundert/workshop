import { Array, Data, Option, pipe, Predicate } from 'effect';

import { type Dashboard, isLoading, isLost } from '#src/app/dashboard.ts';
import { gatesOf } from '#src/app/gates.ts';
import { isWorking } from '#src/features/map/model/session.ts';
import { type WorkMap, workMap } from '#src/features/map/model/work-map.ts';
import { mergeGroups } from '#src/features/merges/model/merge-groups.ts';
import { isOver, isReady, isTicked, type Merge, mergeName } from '#src/features/merges/model/merge.ts';
import { type Appointment, nextAppointment } from '#src/features/overview/model/appointment.ts';
import { Headline } from '#src/features/overview/model/headline.ts';
import type { Status } from '#src/features/overview/model/status.ts';
import { taskGroups } from '#src/features/tasks/model/task-groups.ts';
import { isDone, type Task, taskName } from '#src/features/tasks/model/task.ts';
import { documentsOf, hasDocuments } from '#src/shared/model/collection.ts';

/**
 * The one thing that the owner does next.
 */
export type NextThing = Data.TaggedEnum<{
  readonly MergeNext: {
    readonly merge: Merge;
  };
  readonly TaskNext: {
    readonly task: Task;
  };
}>;

/**
 * Makes the next thing and tells its kinds apart.
 */
export const NextThing = Data.taggedEnum<NextThing>();

/**
 * What the parts of the page show together.
 */
interface DashboardView {
  readonly appointment: Option.Option<Appointment>;
  readonly dueMerges: readonly Merge[];
  readonly dueTasks: readonly Task[];
  readonly headline: Headline;
  readonly map: WorkMap;
  readonly next: Option.Option<NextThing>;
  readonly status: Option.Option<Status>;
}

/**
 * When a task that is not due yet will need the owner.
 */
const taskAppointment = (task: Task): Option.Option<Appointment> => {
  if (isDone(task) || Option.contains(task.group, 'now')) {
    return Option.none();
  }

  return Option.map(task.expected, (expected) => {
    return {
      expected,
      holds: task.holds,
      title: taskName(task),
    };
  });
};

/**
 * When a merge that is not ready yet will need the owner.
 */
const mergeAppointment = (merge: Merge): Option.Option<Appointment> => {
  if (isReady(merge) || isOver(merge)) {
    return Option.none();
  }

  return Option.map(merge.expected, (expected) => {
    return {
      expected,
      holds: Option.none(),
      title: `${mergeName(merge)}, to merge`,
    };
  });
};

/**
 * What waits for the owner now, each kind in its order.
 */
const dueThings = ({ merges, tasks }: Dashboard): Pick<DashboardView, 'dueMerges' | 'dueTasks'> => {
  return {
    dueMerges: Array.filter(mergeGroups(documentsOf(merges)).ready, Predicate.not(isTicked)),
    dueTasks: taskGroups(documentsOf(tasks)).due,
  };
};

/**
 * What the page can say at its top. A bare list that is never bare is lost, so nothing is said for sure then.
 */
const headlineOf = (dashboard: Dashboard): Headline => {
  if (isLost(dashboard)) {
    return Headline.Lost();
  }

  if (isLoading(dashboard)) {
    return Headline.Loading();
  }

  if (!Array.every([dashboard.merges, dashboard.sessions, dashboard.tasks], hasDocuments)) {
    return Headline.Incomplete();
  }

  const { dueMerges, dueTasks } = dueThings(dashboard);

  return Headline.Known({
    mergeCount: dueMerges.length,
    taskCount: dueTasks.length,
    workingCount: Array.filter(documentsOf(dashboard.sessions), isWorking).length,
  });
};

/**
 * One thing stands at the top of the page: a merge first, since sessions wait for it.
 */
const nextOf = ({ dueMerges, dueTasks }: Pick<DashboardView, 'dueMerges' | 'dueTasks'>) => {
  return pipe(
    Array.head(dueMerges),
    Option.map((merge): NextThing => {
      return NextThing.MergeNext({
        merge,
      });
    }),
    Option.orElse(() => {
      return Option.map(Array.head(dueTasks), (task): NextThing => {
        return NextThing.TaskNext({
          task,
        });
      });
    }),
  );
};

/**
 * What the parts of the page show of the stored documents.
 */
export const dashboardView = (dashboard: Dashboard): DashboardView => {
  const due = dueThings(dashboard);
  const merges = documentsOf(dashboard.merges);
  const tasks = documentsOf(dashboard.tasks);
  const taskAppointments = Array.map(tasks, taskAppointment);
  const mergeAppointments = Array.map(merges, mergeAppointment);

  return {
    ...due,
    appointment: nextAppointment(Array.getSomes([...taskAppointments, ...mergeAppointments])),
    headline: headlineOf(dashboard),
    map: workMap({
      gates: gatesOf({
        ...due,
        merges,
        tasks,
      }),
      sessions: documentsOf(dashboard.sessions),
      streams: documentsOf(dashboard.streams),
    }),
    next: nextOf(due),
    status: Array.findFirst(documentsOf(dashboard.status), ({ id }) => {
      return id === 'now';
    }),
  };
};
