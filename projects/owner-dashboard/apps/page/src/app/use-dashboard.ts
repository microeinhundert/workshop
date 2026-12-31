import { Effect, Stream } from 'effect';
import { useEffect, useState } from 'react';

import { type Dashboard, LOADING_DASHBOARD } from '#src/app/dashboard.ts';
import { followedDashboard } from '#src/app/lib/followed-dashboard.ts';
import { DocumentStore } from '#src/shared/model/document-store.ts';

/**
 * The dashboard as it is stored now, for as long as the component is there.
 */
export const useDashboard = (documentStore: DocumentStore['Service']): Dashboard => {
  const [dashboard, setDashboard] = useState(LOADING_DASHBOARD);

  useEffect(() => {
    const controller = new AbortController();

    const following = Stream.runForEach(Stream.provideService(followedDashboard, DocumentStore, documentStore), (changed) => {
      return Effect.sync(() => {
        setDashboard(changed);
      });
    });

    Effect.runFork(following, {
      signal: controller.signal,
    });

    return () => {
      controller.abort();
    };
  }, [documentStore]);

  return dashboard;
};
