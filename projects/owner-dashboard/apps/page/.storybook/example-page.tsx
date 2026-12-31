import { Effect } from 'effect';
import { type ReactElement, useState } from 'react';

import { EXAMPLE_NOW } from '#.storybook/example-moments.ts';
import { makeInMemoryStore, type StoredCollections } from '#.storybook/stored-documents.ts';
import { DashboardPage } from '#src/app/ui/dashboard-page.tsx';

/**
 * Props of {@link ExamplePage}.
 */
interface ExamplePageProps {
  readonly documents: StoredCollections;
  /**
   * Whether the store saves nothing.
   */
  readonly refusesChanges: boolean;
}

/**
 * The whole page over documents in memory, which are its own: what one story changes, no other one sees.
 */
export const ExamplePage = ({ documents, refusesChanges }: ExamplePageProps): ReactElement => {
  const [documentStore] = useState(() => {
    return Effect.runSync(makeInMemoryStore(documents, refusesChanges));
  });

  return <DashboardPage documentStore={documentStore} now={EXAMPLE_NOW} />;
};
