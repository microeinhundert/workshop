import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit } from 'effect';

import { checkoutFirst, checkoutNext, writesDuring } from '#tests/helpers/files-run.ts';
import { summaryOf } from '#tests/helpers/release-scenario.ts';
import { attachAtTag, NPM_LEFT, reconfigured } from '#tests/helpers/removed-files.ts';
import { approveStep, attachStep, cutAndAgain, NPM_AND_PERSON, rejectStep, runStep, type SharedPlace, sharedProject, type ShownShared, shownShared } from '#tests/helpers/shared-release.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * What the draft of 1.3.0 carries of npm's and the workflow's files.
 */
const WITHOUT_ARCHIVE = 'widgets@1.3.0 draft with acme-widgets-1.3.0.tgz, schema.json';

/**
 * The GitHub Release of 1.3.0 published with every file.
 */
const WHOLE = 'widgets@1.3.0 published with acme-widgets-1.3.0.tgz, schema.json, widgets-1.3.0.tar.gz';

/**
 * What the world shows of 1.3.0 once npm's approval is finished and its GitHub Release published; GitHub covers npm's
 * `success` with `inactive`, since the files' is the newer one of the lane.
 */
const SETTLED: ShownShared = {
  deployments: ['files 1.3.0 in widgets/prod: success < in_progress < pending', 'package 1.3.0 in widgets/prod: inactive < success < in_progress < pending'],
  latest: 'widgets@1.3.0',
  npm: 'published',
  releases: [WHOLE],
};

/**
 * The writes of the run that settles an approved version with every file: npm's Deployment `in_progress` and `success`,
 * the files' `in_progress`, the publication and its `success`.
 */
const SETTLING_WRITES = 5;

/**
 * 1.3.0 staged on npm, its draft lacking the archive a person builds.
 */
const waitingVersion = Effect.gen(function* () {
  const place = yield* sharedProject(NPM_AND_PERSON);
  yield* runStep('run-1')(place);

  return place;
});

layer(SCENARIO_SERVICES)('A version whose `files` target is removed beside npm while it waits', (it) => {
  it.effect('is never published without its files, and is published once the last one is attached', () => {
    return Effect.gen(function* () {
      const place = yield* waitingVersion;
      const changed = yield* reconfigured(place, NPM_LEFT);
      yield* approveStep(changed);
      yield* runStep('run-2')(changed);
      const between = yield* shownShared(changed);
      const summary = yield* summaryOf(place.world, 'run-2');
      yield* attachAtTag(place, changed);

      yield* runStep('run-3')(changed);

      const shown = yield* shownShared(changed);
      const later = yield* writesDuring(place.world, runStep('run-4')(changed));
      assert.deepStrictEqual([between.releases, between.latest], [[WITHOUT_ARCHIVE], null]);
      assert.include(summary, '- @acme/widgets 1.3.0: approved on npm and its Deployment to prod succeeded; its GitHub Release is published once it has every release file.');
      assert.include(summary, '@acme/widgets 1.3.0 waits for 1 file: widgets-1.3.0.tar.gz.');
      assert.deepStrictEqual(shown, SETTLED);
      assert.strictEqual(later, 0);
    });
  });

  it.effect('is published by the next run where npm’s approval was finished before the removal and the last file is attached', () => {
    return Effect.gen(function* () {
      const place = yield* waitingVersion;
      yield* approveStep(place);
      yield* runStep('run-2')(place);
      const changed = yield* reconfigured(place, NPM_LEFT);
      yield* runStep('run-3')(changed);
      const between = yield* shownShared(changed);
      const summary = yield* summaryOf(place.world, 'run-3');
      yield* attachAtTag(place, changed);

      yield* runStep('run-4')(changed);

      const shown = yield* shownShared(changed);
      assert.deepStrictEqual([between.releases, between.latest], [[WITHOUT_ARCHIVE], null]);
      assert.notInclude(summary, 'its GitHub Release is published and');
      assert.deepStrictEqual(shown, SETTLED);
    });
  });

  it.effect.each(Array.range(1, SETTLING_WRITES))('ends the same where the run that settles it is cut off after write %i and run again', (write) => {
    return Effect.gen(function* () {
      const place = yield* waitingVersion;
      yield* attachStep(place);
      const changed = yield* reconfigured(place, NPM_LEFT);
      yield* approveStep(changed);

      const { again, cut } = yield* cutAndAgain(changed, runStep('run-2'), write);

      const shown = yield* shownShared(changed);
      const later = yield* writesDuring(place.world, runStep('run-3')(changed));
      assert.deepStrictEqual([Exit.hasInterrupts(cut), Exit.isSuccess(again)], [true, true]);
      assert.deepStrictEqual(shown, SETTLED);
      assert.strictEqual(later, 0);
    });
  });

  it.effect('leaves the latest badge with a newer version released on npm alone meanwhile', () => {
    return Effect.gen(function* () {
      const place = yield* waitingVersion;
      yield* approveStep(place);
      const changed = yield* reconfigured(place, NPM_LEFT);

      const next: SharedPlace = {
        ...changed,
        version: '1.4.0',
      };

      yield* checkoutNext(place.world, changed.configFile);
      yield* runStep('run-2')(next);
      yield* approveStep(next);
      yield* runStep('run-3')(next);
      yield* checkoutFirst(place.world, place.configFile);
      yield* attachStep(place);
      yield* checkoutNext(place.world, changed.configFile);

      yield* runStep('run-4')(next);

      const shown = yield* shownShared(next);
      assert.strictEqual(shown.latest, 'widgets@1.4.0');
      assert.sameMembers([...shown.releases], [WHOLE, 'widgets@1.4.0 published with acme-widgets-1.4.0.tgz']);
    });
  });

  it.effect('leaves it there where the target is put back after that release', () => {
    return Effect.gen(function* () {
      const place = yield* waitingVersion;
      yield* approveStep(place);
      const changed = yield* reconfigured(place, NPM_LEFT);

      const next: SharedPlace = {
        ...changed,
        version: '1.4.0',
      };

      yield* checkoutNext(place.world, changed.configFile);
      yield* runStep('run-2')(next);
      yield* approveStep(next);
      yield* runStep('run-3')(next);
      yield* checkoutFirst(place.world, place.configFile);
      yield* attachStep(place);
      const restored = yield* reconfigured(next, NPM_AND_PERSON);

      yield* runStep('run-4')(restored);

      const shown = yield* shownShared(restored);
      assert.strictEqual(shown.latest, 'widgets@1.4.0');
      assert.sameMembers([...shown.releases], [WHOLE, 'widgets@1.4.0 published with acme-widgets-1.4.0.tgz']);
    });
  });

  it.effect('leaves it there where the run that tagged the older version is run again', () => {
    return Effect.gen(function* () {
      const place = yield* waitingVersion;
      yield* approveStep(place);
      const changed = yield* reconfigured(place, NPM_LEFT);

      const next: SharedPlace = {
        ...changed,
        version: '1.4.0',
      };

      yield* checkoutNext(place.world, changed.configFile);
      yield* runStep('run-2')(next);
      yield* approveStep(next);
      yield* runStep('run-3')(next);
      yield* checkoutFirst(place.world, place.configFile);
      yield* attachStep(place);

      yield* runStep('run-1')(place);

      const shown = yield* shownShared(place);
      assert.strictEqual(shown.latest, 'widgets@1.4.0');
      assert.sameMembers([...shown.releases], [WHOLE, 'widgets@1.4.0 published with acme-widgets-1.4.0.tgz']);
    });
  });

  it.effect('is given up with npm’s version, both Deployments closed', () => {
    return Effect.gen(function* () {
      const place = yield* waitingVersion;
      const changed = yield* reconfigured(place, NPM_LEFT);

      yield* rejectStep(changed);

      const shown = yield* shownShared(changed);
      const later = yield* writesDuring(place.world, runStep('run-2')(changed));
      assert.deepStrictEqual(shown, {
        deployments: ['files 1.3.0 in widgets/prod: failure < pending', 'package 1.3.0 in widgets/prod: failure < pending'],
        latest: null,
        npm: null,
        releases: [],
      });
      assert.strictEqual(later, 0);
    });
  });
});
