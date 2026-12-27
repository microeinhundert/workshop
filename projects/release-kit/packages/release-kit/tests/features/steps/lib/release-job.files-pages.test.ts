import { assert, layer } from '@effect/vitest';
import { Effect, Exit } from 'effect';

import { refusalText } from '#tests/helpers/approval-scenario.ts';
import { REJECTING } from '#tests/helpers/files-plan-rows.ts';
import { checkoutFirst, checkoutNext } from '#tests/helpers/files-run.ts';
import { cutOffAfter, uncut } from '#tests/helpers/release-scenario.ts';
import { PAGES_AND_BUILT, runStep, sharedProject, shownShared } from '#tests/helpers/shared-release.ts';
import { SCENARIO_SERVICES, workflowRunOn } from '#tests/helpers/workflow-jobs.ts';

/**
 * The writes of the release job up to the last file: the tag, the draft, the site build and the two files.
 */
const FILES_ATTACHED = 5;

/**
 * The writes of a run up to the end of the deploy job: then the publication, and the files' Deployment made,
 * `in_progress` and `success`. The site's own follows in the `pages` job.
 */
const FILES_RELEASED = FILES_ATTACHED + 4;

/**
 * A site with files whose first run was cut off right after the given write.
 */
const cutOffSite = Effect.fnUntraced(function* (write: number) {
  const place = yield* sharedProject(PAGES_AND_BUILT);
  yield* cutOffAfter(place.world, write);
  yield* runStep('run-1')(place);
  yield* uncut(place.world);

  return place;
});

layer(SCENARIO_SERVICES)('Files released with a Pages site', (it) => {
  it.effect('are published with it by the release job, before any deploy job, since the `pages` job runs beside that one', () => {
    return Effect.gen(function* () {
      const attached = yield* cutOffSite(FILES_ATTACHED);
      const published = yield* cutOffSite(FILES_ATTACHED + 1);

      const before = yield* shownShared(attached);
      const after = yield* shownShared(published);

      assert.deepStrictEqual(before, {
        deployments: [],
        latest: null,
        npm: null,
        releases: ['widgets@1.3.0 draft with acme-widgets-1.3.0-site.tar.gz, schema.json, widgets-1.3.0.tar.gz'],
      });
      assert.deepStrictEqual(after, {
        deployments: [],
        latest: 'widgets@1.3.0',
        npm: null,
        releases: ['widgets@1.3.0 published with acme-widgets-1.3.0-site.tar.gz, schema.json, widgets-1.3.0.tar.gz'],
      });
    });
  });

  it.effect('take no latest badge from a newer version whose site is not deployed yet, where an older one’s run is finished late', () => {
    return Effect.gen(function* () {
      const place = yield* cutOffSite(FILES_ATTACHED);
      yield* checkoutNext(place.world, place.configFile);
      yield* cutOffAfter(place.world, FILES_RELEASED);
      yield* runStep('run-2')(place);
      yield* uncut(place.world);
      yield* checkoutFirst(place.world, place.configFile);

      const exit = yield* runStep('run-1')(place);

      const shown = yield* shownShared(place);
      assert.isTrue(Exit.isSuccess(exit), refusalText(exit));
      assert.strictEqual(shown.latest, 'widgets@1.4.0');
      assert.deepStrictEqual(shown.releases, ['widgets@1.3.0 published with acme-widgets-1.3.0-site.tar.gz, schema.json, widgets-1.3.0.tar.gz', 'widgets@1.4.0 published with acme-widgets-1.4.0-site.tar.gz, schema.json, widgets-1.4.0.tar.gz']);
    });
  });

  it.effect('cannot be given up apart from it', () => {
    return Effect.gen(function* () {
      const place = yield* cutOffSite(FILES_ATTACHED);
      const before = yield* shownShared(place);

      const exit = yield* workflowRunOn(REJECTING)(place.world, place.configFile, 'reject-1');

      const after = yield* shownShared(place);
      assert.include(refusalText(exit), '@acme/widgets 1.3.0 is released with its site in one run');
      assert.include(refusalText(exit), 'rerun the run that began this one, which GitHub allows for 30 days.');
      assert.deepStrictEqual(after, before);
    });
  });
});
