import { Effect, Stream } from 'effect';
import { useEffect, useState } from 'react';

import { type Dashboard, LOADING_DASHBOARD } from '#src/app/dashboard.ts';

/**
 * The dashboard as it is stored now, for as long as the component is there.
 */
export const useDashboard = (changes: Stream.Stream<Dashboard>): Dashboard => {
  const [dashboard, setDashboard] = useState(LOADING_DASHBOARD);

  useEffect(() => {
    const controller = new AbortController();

    const following = Stream.runForEach(changes, (changed) => {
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
  }, [changes]);

  return dashboard;
};
