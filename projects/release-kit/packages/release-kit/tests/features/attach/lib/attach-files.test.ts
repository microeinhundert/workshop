import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Ref, Struct } from 'effect';

import { refusalText } from '#tests/helpers/approval-scenario.ts';
import { attach, HANDMADE_NAME, startedRuns, TWO_HANDMADE_CONFIG, TWO_HANDMADE_RELEASED, waitingProject } from '#tests/helpers/attach-scenario.ts';
import { changeFiles, shownFiles, writesDuring } from '#tests/helpers/files-run.ts';
import { halfUploadedAsset } from '#tests/helpers/release-assets.ts';
import { cutOffAfter, uncut, workflowRun } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * The writes of `attach` that attaches both files of a version: an upload each, and the start of the workflow.
 */
const ATTACH_WRITES = 3;

/**
 * The writes of `attach` that replaces one half-uploaded file: its deletion, the upload, and the start of the workflow.
 */
const REPLACE_WRITES = 3;

/**
 * {@link waitingProject} whose archive's upload broke off halfway.
 */
const halfUploadedProject = Effect.gen(function* () {
  const project = yield* waitingProject();

  yield* changeFiles(project.world, (assets) => {
    return [...assets, halfUploadedAsset(2, HANDMADE_NAME)];
  });

  return project;
});

layer(SCENARIO_SERVICES)('Attaching from a person’s machine', (it) => {
  it.effect('has the run it starts publish the version', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject(TWO_HANDMADE_CONFIG);

      const writes = yield* writesDuring(
        world,
        attach({
          configFile,
          world,
        }),
      );

      const runs = yield* startedRuns(world, configFile);
      const shown = yield* shownFiles(world);
      assert.strictEqual(writes, ATTACH_WRITES);
      assert.deepStrictEqual(Array.map(runs, Exit.isSuccess), [true]);
      assert.deepStrictEqual(shown, TWO_HANDMADE_RELEASED);
    });
  });

  it.effect.each(Array.range(1, ATTACH_WRITES))('ends as an uninterrupted command where it is cut off after write %i and run again', (write) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject(TWO_HANDMADE_CONFIG);
      yield* cutOffAfter(world, write);

      const cut = yield* attach({
        configFile,
        world,
      });

      yield* uncut(world);

      const again = yield* attach({
        configFile,
        world,
      });

      yield* startedRuns(world, configFile);

      const shown = yield* shownFiles(world);
      assert.strictEqual(refusalText(again), '');
      assert.deepStrictEqual([Exit.hasInterrupts(cut), Exit.isSuccess(again)], [true, true]);
      assert.deepStrictEqual(shown, TWO_HANDMADE_RELEASED);
    });
  });

  it.effect.each(Array.range(1, REPLACE_WRITES))('replaces what a broken-off upload left, though it is cut off after write %i and run again', (write) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* halfUploadedProject;
      yield* cutOffAfter(world, write);

      const cut = yield* attach({
        configFile,
        world,
      });

      yield* uncut(world);

      yield* attach({
        configFile,
        world,
      });

      const { releases } = yield* Ref.get(world.state);

      const files = Array.flatMap(releases, ({ assets }) => {
        return Array.map(assets, Struct.pick(['name', 'state']));
      });

      assert.isTrue(Exit.hasInterrupts(cut));
      assert.deepStrictEqual(files, [
        {
          name: 'schema.json',
          state: 'uploaded',
        },
        {
          name: HANDMADE_NAME,
          state: 'uploaded',
        },
      ]);
    });
  });

  it.effect('has any later run publish what a command attached before it was cut off without starting one', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject(TWO_HANDMADE_CONFIG);
      yield* cutOffAfter(world, ATTACH_WRITES - 1);

      yield* attach({
        configFile,
        world,
      });

      yield* uncut(world);

      yield* workflowRun(world, configFile, 'run-2');

      const shown = yield* shownFiles(world);
      assert.deepStrictEqual(shown, TWO_HANDMADE_RELEASED);
    });
  });
});
