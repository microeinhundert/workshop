import { Array, type DateTime, Option, type Stream, Struct } from 'effect';
import type { ReactElement } from 'react';

import { dashboardView, NextThing } from '#src/app/dashboard-view.ts';
import { type Dashboard, hasLost, isLoading, isLost } from '#src/app/dashboard.ts';
import { type MenuPart, PageMenu } from '#src/app/ui/page-menu.tsx';
import { useDashboard } from '#src/app/use-dashboard.ts';
import { useMoment } from '#src/app/use-moment.ts';
import { useOwnerChanges } from '#src/app/use-owner-changes.ts';
import { DecisionSection } from '#src/features/decisions/ui/decision-section.tsx';
import { LogSection } from '#src/features/log/ui/log-section.tsx';
import { MapSection } from '#src/features/map/ui/map-section.tsx';
import { TickableMerge } from '#src/features/merges/ui/merge-entry.tsx';
import { MergeSection } from '#src/features/merges/ui/merge-section.tsx';
import { freshnessOf } from '#src/features/overview/model/freshness.ts';
import { Glance } from '#src/features/overview/ui/glance.tsx';
import { NextCard } from '#src/features/overview/ui/next-card.tsx';
import { OverviewHeader } from '#src/features/overview/ui/overview-header.tsx';
import { DoneTasks } from '#src/features/tasks/ui/done-tasks.tsx';
import { DueTask } from '#src/features/tasks/ui/task-entry.tsx';
import { TaskSection } from '#src/features/tasks/ui/task-section.tsx';
import { documentsOf, hasDocuments } from '#src/shared/model/collection.ts';
import type { DocumentStore } from '#src/shared/model/document-store.ts';
import type { OnOwnerChange } from '#src/shared/model/owner-change.ts';
import { Band } from '#src/shared/ui/band.tsx';
import { ShortMessages } from '#src/shared/ui/short-messages.tsx';

/**
 * Props of {@link DashboardPage}: where its documents are kept, and the time where the reader is.
 */
interface DashboardPageProps {
  readonly documentStore: DocumentStore['Service'];
  /**
   * The times that come while the page is open.
   */
  readonly moments: Stream.Stream<DateTime.Zoned>;
  readonly now: DateTime.Zoned;
}

/**
 * Props of the parts of the page.
 */
interface PartProps {
  readonly dashboard: Dashboard;
  readonly now: DateTime.Zoned;
  readonly onChange: OnOwnerChange;
}

/**
 * How far what the page shows can be trusted, as soon as there is anything to say about it.
 */
const trustOf = (dashboard: Dashboard, now: DateTime.Zoned) => {
  if (isLost(dashboard)) {
    return Option.some({
      isDoubtful: true,
      text: 'Reload the page, signed in to your account.',
    });
  }

  if (hasLost(dashboard)) {
    return Option.some({
      isDoubtful: true,
      text: 'A part of the dashboard could not be read. Reload the page.',
    });
  }

  if (isLoading(dashboard)) {
    return Option.none();
  }

  const checkedAt = Option.flatMap(dashboardView(dashboard).status, ({ checkedAt: time }) => {
    return time;
  });

  return Option.some(freshnessOf(checkedAt, now));
};

/**
 * A part in which nothing waits for the owner.
 */
const quietPart = (anchor: string, name: string): MenuPart => {
  return {
    anchor,
    count: 0,
    name,
  };
};

/**
 * The parts that the menu names, which are those that are there.
 */
const menuParts = (dashboard: Dashboard): readonly MenuPart[] => {
  const { dueMerges, dueTasks } = dashboardView(dashboard);

  return [
    {
      anchor: 'merges',
      count: dueMerges.length,
      name: 'Merge',
    },
    {
      anchor: 'tasks',
      count: dueTasks.length,
      name: 'Do',
    },
    ...(hasDocuments(dashboard.decisions) ? [quietPart('decisions', 'Decisions')] : []),
    quietPart('map', 'Map'),
    quietPart('log', 'Log'),
  ];
};

/**
 * What the page says first: the one thing that the owner does next, the way to each part, and what they plan with.
 */
const PageTop = ({ dashboard, now, onChange }: PartProps) => {
  const { appointment, headline, next, status } = dashboardView(dashboard);

  const entry = Option.map(
    next,
    NextThing.$match({
      MergeNext: ({ merge }) => {
        return <TickableMerge key={merge.id} level={2} merge={merge} now={now} onChange={onChange} />;
      },
      TaskNext: ({ task }) => {
        return <DueTask key={task.id} level={2} onChange={onChange} task={task} />;
      },
    }),
  );

  return (
    <>
      <OverviewHeader headline={headline} isCalm={Option.isNone(next)} trust={trustOf(dashboard, now)}>
        {Option.isSome(entry) && <NextCard entry={entry.value} />}
      </OverviewHeader>
      <PageMenu parts={menuParts(dashboard)} />
      <Glance appointment={appointment} now={now} status={status} />
    </>
  );
};

/**
 * What the owner merges and does, without the one thing that stands at the top.
 */
const OwnerWork = ({ dashboard, now, onChange }: PartProps) => {
  const { map, next } = dashboardView(dashboard);
  const nextMerge = Option.filter(next, NextThing.$is('MergeNext'));
  const nextTask = Option.filter(next, NextThing.$is('TaskNext'));

  const tasksOnMap = Array.filter(map.gates, ({ kind }) => {
    return kind === 'task';
  });

  return (
    <Band columns={2} isTinted={false}>
      <MergeSection
        elsewhere={Option.map(nextMerge, ({ merge }) => {
          return merge.id;
        })}
        merges={dashboard.merges}
        now={now}
        onChange={onChange}
      />
      <TaskSection
        elsewhere={Option.map(nextTask, ({ task }) => {
          return task.id;
        })}
        onChange={onChange}
        onMap={Array.map(tasksOnMap, Struct.get('id'))}
        tasks={dashboard.tasks}
      />
    </Band>
  );
};

/**
 * The whole page.
 */
export const DashboardPage = ({ documentStore, moments, now: first }: DashboardPageProps): ReactElement => {
  const dashboard = useDashboard(documentStore);
  const now = useMoment(first, moments);
  const { messages, onChange } = useOwnerChanges(documentStore);
  const decisions = documentsOf(dashboard.decisions);

  return (
    <>
      <PageTop dashboard={dashboard} now={now} onChange={onChange} />
      <main aria-busy={isLoading(dashboard)}>
        <OwnerWork dashboard={dashboard} now={now} onChange={onChange} />
        {Array.isReadonlyArrayNonEmpty(decisions) && (
          <Band columns={1} isTinted={false}>
            <DecisionSection decisions={decisions} now={now} onChange={onChange} />
          </Band>
        )}
        <Band columns={1} isTinted>
          <MapSection map={dashboardView(dashboard).map} now={now} sessions={dashboard.sessions} />
        </Band>
        <Band columns={1} isTinted={false}>
          <LogSection entries={documentsOf(dashboard.log)} now={now} />
          <DoneTasks onChange={onChange} tasks={documentsOf(dashboard.tasks)} />
        </Band>
      </main>
      <ShortMessages messages={messages} />
    </>
  );
};
