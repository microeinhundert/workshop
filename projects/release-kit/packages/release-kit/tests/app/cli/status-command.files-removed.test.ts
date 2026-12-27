import { assert, layer } from '@effect/vitest';
import { Effect, Ref, Struct } from 'effect';

import type { World } from '#tests/helpers/fake-world.ts';
import { changeRelease } from '#tests/helpers/files-run.ts';
import { filesStatus } from '#tests/helpers/files-status.ts';
import { PERSON_CONFIG } from '#tests/helpers/person-files.ts';
import { NPM_LEFT, reconfigured, WIDGETS_REMOVED } from '#tests/helpers/removed-files.ts';
import { NPM_AND_PERSON, rejectStep, runStep, sharedProject } from '#tests/helpers/shared-release.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * The line that says why a workspace without a `files` target is shown.
 */
const REMOVED = '- The configuration has no `files` target of it any more.';

// A test console per case, so each reads only what its own run printed.
layer(SCENARIO_SERVICES, {
  buildPerTest: true,
})('release-kit status, a removed files target', (it) => {
  it.effect('says beside an npm target what the draft of a waiting version still lacks', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(NPM_AND_PERSON);
      yield* runStep('run-1')(place);
      const changed = yield* reconfigured(place, NPM_LEFT);

      const [removed, line] = yield* filesStatus(changed.world, changed.configFile);

      assert.strictEqual(removed, REMOVED);
      assert.include(line, '- 1.3.0 is not released: its draft GitHub Release lacks `widgets-1.3.0.tar.gz` (from a person).');
    });
  });

  it.effect('says of a workspace without any target that its version is not published, and the two ways out', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(PERSON_CONFIG);
      yield* runStep('run-1')(place);
      const changed = yield* reconfigured(place, WIDGETS_REMOVED);

      const lines = yield* filesStatus(changed.world, changed.configFile);

      assert.deepStrictEqual(lines, [
        REMOVED,
        '- @acme/widgets 1.3.0 is not published: its draft GitHub Release on widgets@1.3.0 lacks widgets-1.3.0.tar.gz, and the configuration has no target of @acme/widgets any more. Put its files target back until the version is released, or give it up with a manual run’s `reject` input `@acme/widgets@1.3.0`.',
      ]);
    });
  });

  it.effect('says of a workspace without any target that no draft of its version is seen, and the two ways out', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(PERSON_CONFIG);
      yield* runStep('run-1')(place);
      const changed = yield* reconfigured(place, WIDGETS_REMOVED);

      yield* Ref.update(changed.world.state, (state): World => {
        return Struct.assign(state, {
          releases: [],
        });
      });

      const lines = yield* filesStatus(changed.world, changed.configFile);

      assert.deepStrictEqual(lines, [
        REMOVED,
        '- @acme/widgets 1.3.0 is not published: it has no GitHub Release on widgets@1.3.0, and the configuration has no target of @acme/widgets any more. Put its files target back until the version is released, or give it up with a manual run’s `reject` input `@acme/widgets@1.3.0`. A draft shows only to a token with push access.',
      ]);
    });
  });

  it.effect('promises no run for a version a person published, whose workspace has no target', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(PERSON_CONFIG);
      yield* runStep('run-1')(place);
      const changed = yield* reconfigured(place, WIDGETS_REMOVED);

      yield* changeRelease(changed.world, (release) => {
        return Struct.assign(release, {
          draft: false,
        });
      });

      const lines = yield* filesStatus(changed.world, changed.configFile);

      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('says nothing of a rejected version', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(NPM_AND_PERSON);
      yield* runStep('run-1')(place);
      yield* rejectStep(place);
      const changed = yield* reconfigured(place, NPM_LEFT);

      const lines = yield* filesStatus(changed.world, changed.configFile);

      assert.deepStrictEqual(lines, []);
    });
  });
});
