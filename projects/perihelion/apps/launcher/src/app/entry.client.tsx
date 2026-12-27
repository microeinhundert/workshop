import { Effect, Predicate } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { startTransition, StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { HydratedRouter } from 'react-router/dom';

import { pageFaultReporter, sendPageFault } from '#src/features/reports/lib/page-faults.ts';

/**
 * Tells the main program of an error of the page.
 */
const reportFault = pageFaultReporter((fault) => {
  Effect.runFork(Effect.provide(sendPageFault(fault), FetchHttpClient.layer));
});

// What nothing on the page caught. React hands its own such errors to the window too.
addEventListener('error', ({ error }: ErrorEvent) => {
  if (Predicate.isNotNullish(error)) {
    reportFault(error);
  }
});

addEventListener('unhandledrejection', ({ reason }) => {
  reportFault(reason);
});

// The page as it was rendered comes to life, as React Router's own entry does it. What its error boundaries catch is
// told of here.
startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter onError={reportFault} />
    </StrictMode>,
  );
});
