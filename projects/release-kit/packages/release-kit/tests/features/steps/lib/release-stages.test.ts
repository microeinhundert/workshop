import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Function, Option, Struct } from 'effect';

import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { artifactFor } from '#src/features/steps/lib/release-stages.ts';
import { makeWorld, RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { meetingPoint } from '#tests/helpers/meeting-point.ts';
import { STAGING } from '#tests/helpers/observed-widgets.ts';
import { cutOffAfter, factsOf, PUSH_TO_MAIN, REJECTED_DEPLOYMENT, summaryOf, uncut, WIDGETS_CONFIG, WIDGETS_ENTRY, widgetsRepository, workflowRun, workflowRunOn, writesOf } from '#tests/helpers/release-scenario.ts';

layer(NodeServices.layer)('Release stages', (it) => {
  it.effect('stages an untagged npm version: tag on the released commit, draft release with the entry and the tarball, awaiting approval', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();

      const exit = yield* workflowRun(world, configFile, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts.registry, {
        '@acme/widgets': {
          '1.3.0': {
            distTag: 'latest',
            gitHead: RELEASED_COMMIT,
            status: 'staged',
          },
        },
      });
      assert.deepStrictEqual(facts.tags, {
        'widgets@1.3.0': RELEASED_COMMIT,
      });
      assert.deepStrictEqual(facts.releases, [
        {
          assets: [
            {
              digest: Option.none(),
              name: 'acme-widgets-1.3.0.tgz',
            },
          ],
          body: WIDGETS_ENTRY,
          draft: true,
          id: 2,
          name: 'widgets@1.3.0',
          prerelease: false,
          tag: 'widgets@1.3.0',
        },
      ]);
      const summary = yield* summaryOf(world, 'run-1');
      assert.include(summary, '- @acme/widgets 1.3.0: staged on npm under `latest`, tagged widgets@1.3.0 with a draft GitHub Release; awaiting approval.');
      assert.include(summary, '### Awaiting approval\n\n- @acme/widgets 1.3.0 (widgets@1.3.0)');
    });
  });

  it.effect('does nothing on a rerun of a finished staging, and still lists the version as awaiting approval', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();
      yield* workflowRun(world, configFile, 'run-1');
      const staged = yield* factsOf(world);
      yield* cutOffAfter(world, 1000);

      const exit = yield* workflowRun(world, configFile, 'run-2');

      assert.isTrue(Exit.isSuccess(exit));
      const rerun = yield* factsOf(world);
      const writes = yield* writesOf(world);
      const summary = yield* summaryOf(world, 'run-2');
      assert.deepStrictEqual(rerun, staged);
      assert.strictEqual(writes, 0);
      assert.include(summary, '### Awaiting approval\n\n- @acme/widgets 1.3.0 (widgets@1.3.0)');
    });
  });

  it.effect('ends in the same world when a run is cut off after any write and run again', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const uninterrupted = yield* makeWorld();
      yield* cutOffAfter(uninterrupted, 1000);
      yield* workflowRun(uninterrupted, configFile, 'run-1');
      const writes = yield* writesOf(uninterrupted);
      const expected = yield* factsOf(uninterrupted);

      const reruns = yield* Effect.forEach(
        Array.range(1, writes),
        (cut) => {
          return Effect.gen(function* () {
            const world = yield* makeWorld();
            yield* cutOffAfter(world, cut);
            const cutOff = yield* workflowRun(world, configFile, 'run-1');
            yield* uncut(world);
            const rerun = yield* workflowRun(world, configFile, 'run-1');
            const facts = yield* factsOf(world);

            return {
              cut,
              cutOff: Exit.hasInterrupts(cutOff),
              facts,
              rerun: Exit.isSuccess(rerun),
            };
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.strictEqual(writes, 6);
      assert.deepStrictEqual(
        reruns,
        Array.map(Array.range(1, writes), (cut) => {
          return {
            cut,
            cutOff: true,
            facts: expected,
            rerun: true,
          };
        }),
      );
    });
  });

  it.effect('ends two concurrent runs in the same world as the one that took the concurrency group first, alone', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();
      // Both runs leave their build stages together and contend for the group; the world lets the other run go at
      // every read and write, so without the group both would stage (both probe, find nothing and write).
      const meeting = yield* meetingPoint(2);
      const contendedRun = workflowRunOn(PUSH_TO_MAIN, meeting.meet);

      const exits = yield* Effect.all([contendedRun(world, configFile, 'run-1'), contendedRun(world, configFile, 'run-2')], {
        concurrency: 'unbounded',
      });

      const concurrent = yield* factsOf(world);

      const staging = Array.map(concurrent.deployments, (deployment) => {
        return deployment.payload.run;
      });

      const single = yield* makeWorld();
      yield* workflowRun(single, configFile, Option.getOrElse(Array.head(staging), Function.constant('run-1')));
      const alone = yield* factsOf(single);
      assert.deepStrictEqual(Array.map(exits, Exit.isSuccess), [true, true]);
      assert.include(['run-1', 'run-2'], Array.join(staging, ','));
      assert.deepStrictEqual(concurrent, alone);
    });
  });

  it.effect('never stages a version whose rejection is recorded, and says so', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');

      const world = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          deployments: [REJECTED_DEPLOYMENT],
        });
      });

      const exit = yield* workflowRun(world, configFile, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts.registry, {});
      const summary = yield* summaryOf(world, 'run-1');
      assert.deepStrictEqual(facts.tags, {});
      assert.include(summary, '- @acme/widgets 1.3.0 was rejected, so it is never staged again.');
    });
  });

  it.effect('fails a push to a branch no lane takes, naming it, and releases nothing', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0', WIDGETS_CONFIG);
      const world = yield* makeWorld();

      const pushToFeature = workflowRunOn(
        ReleaseEventSchema.cases.push.make({
          branch: 'feature',
        }),
      );

      const exit = yield* pushToFeature(world, configFile, 'run-1');

      const message = Option.map(Exit.findErrorOption(exit), Struct.get('message'));
      assert.deepStrictEqual(message, Option.some("release-kit cannot plan widgets's run: no lane of widgets accepts a push to `feature`."));
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts.registry, {});
    });
  });

  it.effect('names a failed download beside a build that made nothing where a job finds no artifact of its release', () => {
    return Effect.gen(function* () {
      const failure = yield* artifactFor([], STAGING).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ArtifactMissing');
      assert.strictEqual(failure.message, `The build job made no artifact of @acme/widgets 1.3.0 from commit ${RELEASED_COMMIT}, or this job could not download it.`);
      assert.strictEqual(failure.fix, "Where this job's 'Download the artifacts' step failed, rerun the failed jobs; otherwise rerun the whole workflow, so that its build job builds the release this job plans.");
    });
  });
});
