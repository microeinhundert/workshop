import { assert, layer } from '@effect/vitest';
import { answerAlways } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Layer } from 'effect';

import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { prepared } from '#tests/helpers/application-scenarios.ts';
import { defectRecording, reportedDefectCauses, ReportedDefects } from '#tests/helpers/reported-defects.ts';

layer(Layer.merge(applicationLayer, defectRecording), {
  buildPerTest: true,
})('Defects of the provider call', (it) => {
  it.effect('reports a provider defect to the error reporters while recording the generation as uncertain', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const reportedDefects = yield* ReportedDefects;

      answerAlways(applicationFixture.generator.submit, () => {
        return Effect.die(new TypeError('Provider defect'));
      });

      const { app, ref } = yield* prepared;

      yield* app.generate(ref);

      const defects = reportedDefectCauses(reportedDefects);

      assert.lengthOf(defects, 1);
    });
  });
});
