import { isDone } from '@microeinhundert/owner-dashboard-documents';
import { Array, Data, type DateTime, Option, pipe } from 'effect';

import { type Dashboard, isLoading, isLost } from '#src/app/dashboard.ts';
import { gatesOf } from '#src/app/gates.ts';
import { trustOf } from '#src/app/trust.ts';
import { isWorking } from '#src/features/map/model/session.ts';
import { type WorkMap, workMap } from '#src/features/map/model/work-map.ts';
import { mergeGroups } from '#src/features/merges/model/merge-groups.ts';
import { isMergeDue, isOver, isReady, type Merge, mergeName } from '#src/features/merges/model/merge.ts';
import { type Appointment, nextAppointment } from '#src/features/overview/model/appointment.ts';
import type { Freshness } from '#src/features/overview/model/freshness.ts';
import { Headline } from '#src/features/overview/model/headline.ts';
import { currentStatus, type Status } from '#src/features/overview/model/status.ts';
import { taskGroups } from '#src/features/tasks/model/task-groups.ts';
import { isTaskDue, type Task, taskName } from '#src/features/tasks/model/task.ts';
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
 * What waits for the owner now, each kind in its order.
 */
interface DueThings {
  readonly dueMerges: readonly Merge[];
  readonly dueTasks: readonly Task[];
}

/**
 * What the parts of the page show together.
 */
export interface DashboardView extends DueThings {
  readonly appointment: Option.Option<Appointment>;
  readonly headline: Headline;
  readonly map: WorkMap;
  readonly next: Option.Option<NextThing>;
  readonly status: Option.Option<Status>;
  /**
   * How far all of this can be trusted, as soon as there is anything to say about it.
   */
  readonly trust: Option.Option<Freshness>;
}

/**
 * When a task that is not due yet will need the owner.
 */
const taskAppointment = (task: Task): Option.Option<Appointment> => {
  if (isDone(task) || isTaskDue(task)) {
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
 * What waits for the owner now, as the lists of the page have it: the next thing at the top is the first of its list.
 */
const dueThings = ({ merges, tasks }: Dashboard): DueThings => {
  return {
    dueMerges: Array.filter(mergeGroups(documentsOf(merges)).ready, isMergeDue),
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
const nextOf = ({ dueMerges, dueTasks }: DueThings) => {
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
export const dashboardView = (dashboard: Dashboard, now: DateTime.Zoned): DashboardView => {
  const status = currentStatus(documentsOf(dashboard.status));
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
        merges,
        tasks,
      }),
      sessions: documentsOf(dashboard.sessions),
      streams: documentsOf(dashboard.streams),
    }),
    next: nextOf(due),
    status,
    trust: trustOf(dashboard, status, now),
  };
};
