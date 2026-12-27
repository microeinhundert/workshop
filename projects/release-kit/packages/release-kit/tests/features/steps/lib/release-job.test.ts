import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Exit, Option, Record, Struct } from 'effect';

import { readArtifacts } from '#src/features/steps/api/artifact-files.ts';
import { buildJob } from '#src/features/steps/lib/build-jobs.ts';
import { publishJob } from '#src/features/steps/lib/publish-job.ts';
import { releaseJob } from '#src/features/steps/lib/release-job.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { factsOf, pushRun, rejectOnNpm, widgetsRepository, workflowRun } from '#tests/helpers/release-scenario.ts';
import { staleOnce } from '#tests/helpers/stale-reads.ts';
import { twoTargetsRepository } from '#tests/helpers/two-targets.ts';
import { EVERY_TARGET, inJob, SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

layer(SCENARIO_SERVICES)('The release job', (it) => {
  it.effect('tags and drafts none of its releases where the artifact of a later one is missing', () => {
    return Effect.gen(function* () {
      const configFile = yield* twoTargetsRepository();
      const world = yield* makeWorld();
      const out = yield* temporaryDirectory({});

      const job = inJob(world, 'run-1');
      yield* job(buildJob(pushRun(configFile), out));
      const downloaded = yield* readArtifacts(out);
      yield* job(publishJob(pushRun(configFile), downloaded, EVERY_TARGET));
      const staged = yield* factsOf(world);

      const exit = yield* job(
        releaseJob(
          pushRun(configFile),
          Array.filter(downloaded, ({ workspace }) => {
            return workspace === '@acme/gadgets';
          }),
        ),
      ).pipe(Effect.exit);

      const facts = yield* factsOf(world);
      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.some('ArtifactMissing'));
      assert.deepStrictEqual(Record.keys(staged.registry), ['@acme/gadgets', '@acme/widgets']);
      assert.deepStrictEqual(facts, staged);
    });
  });

  it.effect('deletes the drafts of a version npm freed on a rejection without asking for its artifact', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();

      yield* workflowRun(world, configFile, 'run-1');
      yield* rejectOnNpm(world, '1.3.0');
      // The plan reads the tag before the run in flight wrote it, the probe after: the plan still releases the version.
      const tag = yield* staleOnce(fakeGitHub(world).tag);

      const exit = yield* releaseJob(pushRun(configFile), []).pipe(
        inJob(world, 'run-2', {
          github: {
            tag,
          },
        }),
        Effect.exit,
      );

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.none());
      const facts = yield* factsOf(world);
      assert.isFalse(Array.some(facts.releases, Struct.get('draft')));
    });
  });
});
