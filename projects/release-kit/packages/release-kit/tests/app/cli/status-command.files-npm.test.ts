import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { filesStatus } from '#tests/helpers/files-status.ts';
import { workflowRun } from '#tests/helpers/release-scenario.ts';
import { approveStep, attachStep, NPM_AND_PERSON, rejectStep, runStep, sharedProject } from '#tests/helpers/shared-release.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

// A test console per case, so each reads only what its own run printed.
layer(SCENARIO_SERVICES, {
  buildPerTest: true,
})('release-kit status, a files target beside an npm target', (it) => {
  it.effect('says of a complete draft that it is published once the version is approved on npm', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(NPM_AND_PERSON);
      yield* runStep('run-1')(place);
      yield* attachStep(place);

      const lines = yield* filesStatus(place.world, place.configFile);

      assert.deepStrictEqual(lines, ['- `prod`: released none', '- 1.3.0 is not released: its draft GitHub Release has every file, and it is published once the version is approved on npm.']);
    });
  });

  it.effect('says of a version npm has published that a person’s file is all it waits for, and that it can no longer be given up', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(NPM_AND_PERSON);
      yield* runStep('run-1')(place);
      yield* approveStep(place);
      yield* workflowRun(place.world, place.configFile, 'run-2');

      const lines = yield* filesStatus(place.world, place.configFile);

      assert.deepStrictEqual(lines, [
        '- `prod`: released none',
        `- 1.3.0 is not released: its draft GitHub Release lacks \`widgets-1.3.0.tar.gz\` (from a person). In a checkout of widgets@1.3.0, attach with \`npx release-kit attach @acme/widgets@1.3.0 --config ${place.configFile}\`; npm has published the version, so it can no longer be given up.`,
      ]);
    });
  });

  it.effect('says nothing of a rejected version', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(NPM_AND_PERSON);
      yield* runStep('run-1')(place);
      yield* rejectStep(place);

      const lines = yield* filesStatus(place.world, place.configFile);

      assert.deepStrictEqual(lines, ['- `prod`: released none']);
    });
  });
});
