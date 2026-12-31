import { Array, type DateTime } from 'effect';
import type { ReactElement } from 'react';

import { isLoading } from '#src/app/dashboard.ts';
import { useDashboard } from '#src/app/use-dashboard.ts';
import { useOwnerChanges } from '#src/app/use-owner-changes.ts';
import { DecisionSection } from '#src/features/decisions/ui/decision-section.tsx';
import { LogSection } from '#src/features/log/ui/log-section.tsx';
import { MergeSection } from '#src/features/merges/ui/merge-section.tsx';
import { documentsOf } from '#src/shared/model/collection.ts';
import type { DocumentStore } from '#src/shared/model/document-store.ts';
import { ShortMessages } from '#src/shared/ui/short-messages.tsx';

/**
 * Props of {@link DashboardPage}: where its documents are kept, and the time where the reader is.
 */
interface DashboardPageProps {
  readonly documentStore: DocumentStore['Service'];
  readonly now: DateTime.Zoned;
}

/**
 * The whole page.
 */
export const DashboardPage = ({ documentStore, now }: DashboardPageProps): ReactElement => {
  const dashboard = useDashboard(documentStore);
  const { messages, onChange } = useOwnerChanges(documentStore);
  const decisions = documentsOf(dashboard.decisions);

  return (
    <>
      <main aria-busy={isLoading(dashboard)}>
        <MergeSection merges={dashboard.merges} now={now} onChange={onChange} />
        {Array.isReadonlyArrayNonEmpty(decisions) && <DecisionSection decisions={decisions} now={now} onChange={onChange} />}
        <LogSection entries={documentsOf(dashboard.log)} now={now} />
      </main>
      <ShortMessages messages={messages} />
    </>
  );
};
