import type { DateTime, Stream } from 'effect';
import type { ReactElement } from 'react';

import type { Dashboard } from '#src/app/dashboard.ts';
import { useDashboard } from '#src/app/use-dashboard.ts';
import { LogSection } from '#src/features/log/ui/log-section.tsx';
import { documentsOf } from '#src/shared/model/collection.ts';

/**
 * Props of {@link DashboardPage}: what is stored, again after each change, and the time where the reader is.
 */
interface DashboardPageProps {
  readonly changes: Stream.Stream<Dashboard>;
  readonly now: DateTime.Zoned;
}

/**
 * The whole page.
 */
export const DashboardPage = ({ changes, now }: DashboardPageProps): ReactElement => {
  const { log } = useDashboard(changes);

  return (
    <main>
      <LogSection entries={documentsOf(log)} now={now} />
    </main>
  );
};
