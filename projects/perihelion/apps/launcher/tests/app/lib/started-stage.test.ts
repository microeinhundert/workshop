import { assert, it } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { Effect, Function, Layer, String } from 'effect';

import { startedStageLayer } from '#src/app/lib/started-stage.ts';
import { AnnouncementId } from '#src/features/announcement/model/announcement.ts';
import { Announcements } from '#src/features/announcement/model/announcements.ts';
import { StageEnvironment } from '#src/features/playback/model/stage-environment.ts';
import { Reports } from '#src/features/reports/model/reports.ts';
import { stillReportsLayer } from '#tests/helpers/recorded-reports.ts';

/**
 * Announcements that are served on a port.
 */
const announcementsLayer = Layer.succeed(
  Announcements,
  Announcements.of({
    announce: Function.constant(Effect.succeed(AnnouncementId.make(String.repeat('0', 64)))),
    stageVariables: {
      PERIHELION_ANNOUNCEMENTS_PORT: '49152',
    },
  }),
);

/**
 * Reports a person has agreed to.
 */
const agreedReportsLayer = Layer.effect(
  Reports,
  Effect.map(Reports, (reports) => {
    return Reports.of({
      ...reports,
      stageVariables: (version) => {
        return Effect.succeed({
          SENTRY_RELEASE: version,
        });
      },
    });
  }),
).pipe(Layer.provide(stillReportsLayer));

it.effect('the Stage is started with the port of the announcements and with where it reports to', () => {
  return Effect.gen(function* () {
    const stageEnvironment = yield* StageEnvironment;
    const variables = yield* stageEnvironment('1.4.0');

    assert.deepStrictEqual(variables, {
      PERIHELION_ANNOUNCEMENTS_PORT: '49152',
      SENTRY_RELEASE: '1.4.0',
    });
  }).pipe(provideBuilt(startedStageLayer.pipe(Layer.provide([announcementsLayer, agreedReportsLayer]))));
});
