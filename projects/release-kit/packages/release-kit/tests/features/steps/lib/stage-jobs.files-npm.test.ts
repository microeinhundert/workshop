import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, FileSystem, Function, Path } from 'effect';

import { writesDuring } from '#tests/helpers/files-run.ts';
import { summaryOf } from '#tests/helpers/release-scenario.ts';
import { approveStep, cutAndAgain, NPM_AND_PERSON, PAGES_AND_BUILT, runStep, sharedProject, shownShared } from '#tests/helpers/shared-release.ts';
import { STORIES, type Story } from '#tests/helpers/shared-stories.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * Every cut of every story: the step it hits and the write it comes right after.
 */
const CUTS = Array.flatMap(STORIES, (story) => {
  return Array.flatMap(story.steps, ({ writes }, place) => {
    return Array.map(Array.range(1, writes), (write) => {
      return {
        ...story,
        place,
        write,
      };
    });
  });
});

layer(SCENARIO_SERVICES)('Files released with another target of their workspace', (it) => {
  it.effect.each<Story>(STORIES)('shares one GitHub Release, published once: $title', ({ config, released, steps, version }) => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(config, version);

      const taken = yield* Effect.forEach(
        steps,
        ({ step }) => {
          return writesDuring(place.world, step(place));
        },
        {
          concurrency: 1,
        },
      );

      const shown = yield* shownShared(place);
      const later = yield* writesDuring(place.world, runStep('run-later')(place));
      assert.deepStrictEqual(
        taken,
        Array.map(steps, ({ writes }) => {
          return writes;
        }),
      );
      assert.deepStrictEqual(shown, released);
      assert.strictEqual(later, 0);
    });
  });

  it.effect.each<
    Story & {
      readonly place: number;
      readonly write: number;
    }
  >(CUTS)('ends the same where step $place is cut off after write $write and done again: $title', ({ config, place: cutPlace, released, steps, version, write }) => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(config, version);

      const exits = yield* Effect.forEach(
        steps,
        ({ step }, index) => {
          if (index !== cutPlace) {
            return Effect.map(step(place), Exit.isSuccess);
          }

          return Effect.map(cutAndAgain(place, step, write), ({ again, cut }) => {
            return Exit.hasInterrupts(cut) && Exit.isSuccess(again);
          });
        },
        {
          concurrency: 1,
        },
      );

      const shown = yield* shownShared(place);
      assert.isTrue(Array.every(exits, Function.identity));
      assert.deepStrictEqual(shown, released);
    });
  });

  it.effect('names in the summaries both things the draft waits for, then npm’s approval apart from the release', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(NPM_AND_PERSON);
      yield* runStep('run-1')(place);
      const first = yield* summaryOf(place.world, 'run-1');
      yield* approveStep(place);
      yield* runStep('run-2')(place);

      const second = yield* summaryOf(place.world, 'run-2');

      assert.include(first, '- @acme/widgets 1.3.0 (files) into prod, tagged widgets@1.3.0, attaching schema.json, then waiting for a person to attach widgets-1.3.0.tar.gz, published once npm has published the version');
      assert.include(first, 'with a draft GitHub Release of its files, which waits for a person to attach widgets-1.3.0.tar.gz and for npm to publish the version.');
      assert.include(first, `or give the version up on npm as well with \`npx release-kit reject --config ${place.configFile} @acme/widgets@1.3.0\`.`);
      assert.include(second, '- @acme/widgets 1.3.0: approved on npm and its Deployment to prod succeeded; its GitHub Release is published once it has every release file.');
      assert.include(second, 'npm has published the version, so it can no longer be given up.');
    });
  });

  it.effect('records npm’s approval in a run whose build would fail, building nothing for a draft that only waits for a person', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const place = yield* sharedProject(NPM_AND_PERSON);
      yield* runStep('run-1')(place);
      yield* approveStep(place);
      yield* fileSystem.remove(path.join(path.dirname(place.configFile), 'packages/widgets/schema.json'));

      const exit = yield* runStep('run-2')(place);

      const shown = yield* shownShared(place);
      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(shown.deployments, ['files 1.3.0 in widgets/prod: pending', 'package 1.3.0 in widgets/prod: success < in_progress < pending']);
    });
  });

  it.effect('says that a site’s files are published with it', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(PAGES_AND_BUILT);

      yield* runStep('run-1')(place);

      const summary = yield* summaryOf(place.world, 'run-1');
      assert.include(summary, 'with a draft GitHub Release of its files, which is published with the site.');
    });
  });
});
