import { assert, layer } from '@effect/vitest';
import { commandRuns } from '@microeinhundert/test-kit';
import { Array, Effect, Exit, Option } from 'effect';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { refusalTag, refusalText, registryStatus, stagedWorld } from '#tests/helpers/approval-scenario.ts';
import { cutOffProject, FILES_ATTACHED } from '#tests/helpers/files-run.ts';
import { deployedByHand, distTagsOf, laneHistory, overtakenWorld } from '#tests/helpers/lane-scenario.ts';
import { approveOnNpm, factsOf, onMaintainersMachine, workflowRun } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES, WIDGETS_WORKFLOW } from '#tests/helpers/workflow-jobs.ts';

/**
 * release-kit's command tree, run on the given arguments.
 */
const releaseKit = commandRuns(releaseKitCommand);

/**
 * `approve` through the command tree, run on the given arguments.
 */
const approve = (args: readonly string[]) => {
  return releaseKit(Array.prepend(args, 'approve'));
};

/**
 * A reference `approve` refuses, what is wrong with it, and the failure it ends with.
 */
interface RefusedReference {
  readonly failure: string;
  readonly reference: string;
  readonly title: string;
}

layer(SCENARIO_SERVICES)('release-kit approve', (it) => {
  it.effect('refuses to approve where the lane’s intended release is no semver version, rather than ordering it', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* overtakenWorld();
      yield* deployedByHand(world, 'prod', 'nightly');

      const exit = yield* approve(['--config', configFile, '@acme/widgets@1.3.0']).pipe(onMaintainersMachine(world));
      const status = yield* registryStatus(world);

      assert.deepStrictEqual(refusalTag(exit), Option.some('VersionMalformed'));
      assert.deepStrictEqual(status, Option.some('staged'));
    });
  });

  it.effect('restores the dist-tag right after approving a version older than the lane’s intended release, which the next run supersedes', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* overtakenWorld();

      const exit = yield* approve(['--config', configFile, '@acme/widgets@1.3.0']).pipe(onMaintainersMachine(world));
      const restored = yield* distTagsOf(world);
      const status = yield* registryStatus(world);
      yield* workflowRun(world, configFile, 'run-4');
      const distTags = yield* distTagsOf(world);
      const history = yield* laneHistory(world, 'prod');

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(status, Option.some('published'));
      assert.deepStrictEqual(restored, {
        latest: '1.4.0',
      });
      assert.deepStrictEqual(distTags, restored);
      assert.deepStrictEqual(history, [
        ['1.3.0', 'inactive'],
        ['1.4.0', 'success'],
      ]);
    });
  });

  it.effect('approves the staged version on npm and starts the release workflow, whose run finishes it', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* stagedWorld();

      const exit = yield* approve(['--config', configFile, '@acme/widgets@1.3.0']).pipe(onMaintainersMachine(world));
      const status = yield* registryStatus(world);
      const approved = yield* factsOf(world);
      yield* workflowRun(world, configFile, 'run-2');
      const finished = yield* factsOf(world);

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(status, Option.some('published'));
      assert.deepStrictEqual(approved.dispatches, [
        {
          ref: 'main',
          workflow: WIDGETS_WORKFLOW,
        },
      ]);
      assert.deepStrictEqual(
        Array.map(finished.releases, (release) => {
          return release.draft;
        }),
        [false],
      );
    });
  });

  it.effect('run again for a version already approved, starts the workflow again and approves nothing twice', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* stagedWorld();
      yield* approveOnNpm(world, '1.3.0');

      const exit = yield* approve(['--config', configFile, '@acme/widgets@1.3.0']).pipe(onMaintainersMachine(world));
      const status = yield* registryStatus(world);
      const facts = yield* factsOf(world);

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(status, Option.some('published'));
      assert.lengthOf(facts.dispatches, 1);
    });
  });

  it.effect.each<RefusedReference>([
    {
      failure: 'InvalidValue',
      reference: 'widgets',
      title: 'names no version, as malformed',
    },
    {
      failure: 'InvalidValue',
      reference: '@acme/widgets@latest',
      title: 'names a dist-tag rather than a version, as malformed',
    },
    {
      failure: 'ApprovalRefused',
      reference: '@acme/gadgets@1.0.0',
      title: 'names no npm target of the Project',
    },
    {
      failure: 'ApprovalRefused',
      reference: '@acme/widgets@9.9.9',
      title: 'names a version that is not staged',
    },
  ])('refuses a reference that $title', ({ failure, reference }) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* stagedWorld();

      const exit = yield* approve(['--config', configFile, reference]).pipe(onMaintainersMachine(world));
      const facts = yield* factsOf(world);

      assert.deepStrictEqual(refusalTag(exit), Option.some(failure));
      assert.deepStrictEqual(facts.dispatches, []);
    });
  });

  it.effect('refuses a version of a files target, which awaits no approval', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);

      const exit = yield* approve(['--config', configFile, '@acme/widgets@1.3.0']).pipe(onMaintainersMachine(world));

      const message = refusalText(exit);
      assert.include(message, '@acme/widgets is a files target, whose versions await no approval');
      assert.include(message, 'run the release workflow by hand with `reject` @acme/widgets@1.3.0');
    });
  });
});
