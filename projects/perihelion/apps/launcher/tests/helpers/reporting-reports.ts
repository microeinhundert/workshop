import { provideBuilt } from '@microeinhundert/effect-kit';
import { Effect, Layer, type Option, type Redacted, Stream } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { thisMachine } from '#src/features/reports/api/this-machine.ts';
import { consentedReportsLayer } from '#src/features/reports/lib/consented-reports.ts';
import { sentryReportServiceLayer } from '#src/features/reports/lib/sentry-report-service.ts';
import { Reports } from '#src/features/reports/model/reports.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import { recordedSentry, SENTRY_ADDRESS } from '#tests/helpers/recorded-sentry.ts';

/**
 * Lets a Launcher do something that reports in the folder, and closes it: gives what it did, and what was sent.
 */
export const reportedIn = Effect.fnUntraced(function* <Value, Failure>(folder: string, effect: Effect.Effect<Value, Failure, Reports>, address: Option.Option<Redacted.Redacted> = SENTRY_ADDRESS) {
  const { clientLayer, sent } = yield* recordedSentry;

  const reportsLayer = consentedReportsLayer(
    sentryReportServiceLayer({
      address,
      environment: 'production',
      names: thisMachine,
      version: '0.1.0',
    }),
  );

  const value = yield* effect.pipe(provideBuilt(Layer.provide(reportsLayer, [clientLayer, Layer.succeed(LauncherFolder, folder), SecureRandom.layerWebCrypto])));

  return {
    sent: yield* sent,
    value,
  };
});

/**
 * What the Launcher knows of the person's choice.
 */
export const chosen = Reports.use(({ changes }) => {
  return Effect.flatMap(Stream.runHead(changes), Effect.fromOption);
});

/**
 * Chooses whether reports are sent.
 */
export const choose = (areSent: boolean) => {
  return Reports.use((reports) => {
    return reports.choose(areSent);
  });
};
