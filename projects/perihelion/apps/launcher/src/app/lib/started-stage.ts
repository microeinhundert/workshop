import { Effect, Layer, Struct } from 'effect';

import { Announcements } from '#src/features/announcement/model/announcements.ts';
import { StageEnvironment } from '#src/features/playback/model/stage-environment.ts';
import { Reports } from '#src/features/reports/model/reports.ts';

/**
 * What the Stage is started with: where the announcements are, and where it
 * reports to, which it only may where the person has agreed, as the reports know.
 */
export const startedStageLayer = Layer.effect(
  StageEnvironment,
  Effect.gen(function* () {
    const announcements = yield* Announcements;
    const reports = yield* Reports;

    return (version: string) => {
      return Effect.map(reports.stageVariables(version), Struct.assign(announcements.stageVariables));
    };
  }),
);
