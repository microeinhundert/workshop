import { Effect, type Layer } from 'effect';

import { createApplication } from '@/app/worker';

/**
 * The deployed application with the given replacement layers, disposed when the calling test's scope closes.
 */
export const scopedApplication = (replacements?: Layer.Layer<never>) => {
  return Effect.acquireRelease(
    Effect.sync(() => {
      return createApplication(replacements);
    }),
    (application) => {
      return application.dispose;
    },
  );
};
