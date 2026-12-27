import { assert, layer } from '@effect/vitest';
import { printedText } from '@microeinhundert/test-kit';
import { Effect, Exit, Option, Ref, String, Struct } from 'effect';
import { TestConsole } from 'effect/testing';

import { failureTag, refusalText } from '#tests/helpers/approval-scenario.ts';
import { attach, attachedNames, HANDMADE_NAME, refusedByGitHub, TWO_HANDMADE_CONFIG, waitingProject } from '#tests/helpers/attach-scenario.ts';
import { changeRelease, deleteSchema, shownFiles, writesDuring } from '#tests/helpers/files-run.ts';
import { attachedAsset } from '#tests/helpers/release-assets.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * What the command printed, line by line.
 */
const printedLines = Effect.map(TestConsole.logLines, (lines) => {
  return String.split(printedText(lines), '\n');
});

// A test console per case, so each reads only what its own run printed.
layer(SCENARIO_SERVICES, {
  buildPerTest: true,
})('release-kit attach', (it) => {
  it.effect('packs the missing file, attaches it and starts the workflow, saying each step', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();

      const exit = yield* attach({
        configFile,
        world,
      });

      const lines = yield* printedLines;
      const { dispatches } = yield* Ref.get(world.state);
      assert.isTrue(Exit.isSuccess(exit), refusalText(exit));
      assert.deepStrictEqual(lines, [
        'acme/widgets, widgets@1.3.0 at c0ffee0, draft; 1 of 2 files is missing.',
        `Packing ${HANDMADE_NAME} from dist/widgets`,
        'Packed 13 B into 35 B (limit 2 GiB)',
        `Uploading ${HANDMADE_NAME}: 100 % (1 KiB of 1 KiB)`,
        `Attached ${HANDMADE_NAME} without a digest, as GitHub recorded it.`,
        'Every file is attached. Started .github/workflows/widgets-release.yml on main, which publishes the release.',
      ]);
      assert.deepStrictEqual(dispatches, [
        {
          ref: 'main',
          workflow: '.github/workflows/widgets-release.yml',
        },
      ]);
    });
  });

  it.effect('runs the script that builds a file, once the files without one are ready, and attaches both', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject(TWO_HANDMADE_CONFIG);

      const exit = yield* attach({
        configFile,
        world,
      });

      const lines = yield* printedLines;
      const { scriptRuns } = yield* Ref.get(world.state);
      const names = yield* attachedNames(world);
      assert.isTrue(Exit.isSuccess(exit), refusalText(exit));
      assert.deepStrictEqual(names, [HANDMADE_NAME, 'manual.pdf']);
      assert.deepStrictEqual(scriptRuns, ['widgets: manual']);
      assert.include(lines, 'Building with `npm run manual`');
    });
  });

  it.effect('attaches only the file `--file` names, and says what the release still waits for', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject(TWO_HANDMADE_CONFIG);

      const exit = yield* attach(
        {
          configFile,
          world,
        },
        ['--file', 'manual.pdf'],
      );

      const lines = yield* printedLines;
      const { dispatches } = yield* Ref.get(world.state);
      const names = yield* attachedNames(world);
      assert.isTrue(Exit.isSuccess(exit), refusalText(exit));
      assert.deepStrictEqual(names, ['manual.pdf']);
      assert.deepStrictEqual(dispatches, []);
      assert.include(
        lines,
        `The release still waits for 1 file: ${HANDMADE_NAME}. In a checkout of widgets@1.3.0, attach with \`npx release-kit attach @acme/widgets@1.3.0 --config ${configFile}\`, or give the version up with a manual run of the release workflow whose \`reject\` input is \`@acme/widgets@1.3.0\`.`,
      );
    });
  });

  it.effect('keeps a file that is there, saying who attached it and that it was not compared', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();
      yield* changeRelease(world, (release) => {
        return Struct.assign(release, {
          assets: [...release.assets, attachedAsset(release.id + 1, HANDMADE_NAME)],
        });
      });

      const writes = yield* writesDuring(
        world,
        attach({
          configFile,
          world,
        }),
      );

      const lines = yield* printedLines;
      assert.strictEqual(writes, 1);
      assert.deepStrictEqual(lines, [
        'acme/widgets, widgets@1.3.0 at c0ffee0, draft; no file is missing.',
        `Kept ${HANDMADE_NAME}, which github-actions[bot] attached on 2026-12-01 09:30 UTC without a digest. It was not compared with the build on this machine; to replace it, delete it on the draft's page while no run of the release workflow is in progress, then run the command again.`,
        'Every file is attached. Started .github/workflows/widgets-release.yml on main, which publishes the release.',
      ]);
    });
  });

  it.effect('is done where the version is published with the file', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();
      yield* changeRelease(world, (release) => {
        return Struct.assign(release, {
          assets: [...release.assets, attachedAsset(release.id + 1, HANDMADE_NAME)],
          draft: false,
        });
      });

      const writes = yield* writesDuring(
        world,
        attach({
          configFile,
          world,
        }),
      );

      const lines = yield* printedLines;
      assert.strictEqual(writes, 0);
      assert.deepStrictEqual(lines, [`widgets@1.3.0 is published with ${HANDMADE_NAME}: there is nothing left to do.`]);
    });
  });

  it.effect('leaves the publication to the run in progress where no Deployment names a workflow yet', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();

      yield* Ref.update(
        world.state,
        Struct.assign({
          deployments: [],
        }),
      );

      const exit = yield* attach({
        configFile,
        world,
      });

      const lines = yield* printedLines;
      const { dispatches } = yield* Ref.get(world.state);
      assert.isTrue(Exit.isSuccess(exit), refusalText(exit));
      assert.deepStrictEqual(dispatches, []);
      assert.include(
        lines,
        'Every file is attached. The run that tagged widgets@1.3.0 publishes the release as it goes on; where that run has ended, rerun it. GitHub reruns no run older than 30 days: release a new version then, and give this one up where that is still possible.',
      );
    });
  });

  it.effect('names the run to rerun where the draft also lacks a file of the workflow, and starts none', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();
      yield* deleteSchema(world);

      const exit = yield* attach({
        configFile,
        world,
      });

      const lines = yield* printedLines;
      const { dispatches } = yield* Ref.get(world.state);
      assert.isTrue(Exit.isSuccess(exit), refusalText(exit));
      assert.deepStrictEqual(dispatches, []);
      assert.include(
        lines,
        'The release still lacks 1 file: schema.json, which the release workflow builds and attaches: a run in progress goes on to publish it; otherwise rerun the run that tagged widgets@1.3.0, whose commit its files are built from. GitHub reruns no run older than 30 days: release a new version then, and give this one up where that is still possible.',
      );
    });
  });

  it.effect('names the workflow to run by hand where GitHub refuses to start it, the files attached', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();

      const exit = yield* attach({
        configFile,
        overrides: {
          github: {
            dispatchWorkflow: () => {
              return Effect.fail(refusedByGitHub('GitHub answered 403 to starting the workflow.'));
            },
          },
        },
        world,
      });

      const shown = yield* shownFiles(world);
      assert.deepStrictEqual(failureTag(exit), Option.some('PublicationNotStarted'));
      assert.strictEqual(
        refusalText(exit),
        'Every file is attached, but the release workflow could not be started: GitHub answered 403 to starting the workflow.\nRun .github/workflows/widgets-release.yml on main by hand (on GitHub: Actions, the workflow, Run workflow), which publishes the release; any later run of it does too. The files stay attached.',
      );
      assert.deepStrictEqual(shown.releases, {
        'widgets@1.3.0': `draft with schema.json, ${HANDMADE_NAME}`,
      });
    });
  });
});
