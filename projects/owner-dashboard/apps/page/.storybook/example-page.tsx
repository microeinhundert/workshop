import { type DateTime, Effect, type Stream } from 'effect';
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
   * The times that come while the page is open.
   */
  readonly moments: Stream.Stream<DateTime.Zoned>;
  /**
   * Whether the store saves nothing.
   */
  readonly refusesChanges: boolean;
}

/**
 * The whole page over documents in memory, which are its own: what one story changes, no other one sees.
 */
export const ExamplePage = ({ documents, moments, refusesChanges }: ExamplePageProps): ReactElement => {
  const [documentStore] = useState(() => {
    return Effect.runSync(makeInMemoryStore(documents, refusesChanges));
  });

  return <DashboardPage documentStore={documentStore} moments={moments} now={EXAMPLE_NOW} />;
};
