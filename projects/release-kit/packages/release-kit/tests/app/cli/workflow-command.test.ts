import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { printedBy } from '@microeinhundert/test-kit/features/logs/lib/console-output.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Exit, FileSystem, Path } from 'effect';
import { Command } from 'effect/cli';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { shippedWorkflow } from '#src/shared/api/shipped-workflow.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { emptyReport, recordedRunner } from '#tests/helpers/recorded-runner.ts';
import { withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * The command line, run on the given arguments.
 */
const releaseKit = Command.runWith(releaseKitCommand, {
  version: '0.0.0',
});

/**
 * The line `workflow` prints where it wrote the copy.
 */
const WROTE = 'Wrote the workflow the installed release-kit ships to `.github/workflows/release-kit.yml`: commit it, and call it from the thin workflow as `uses: ./.github/workflows/release-kit.yml`.';

/**
 * The line `workflow` prints where the copy already was the one shipped.
 */
const ALREADY = '`.github/workflows/release-kit.yml` is already the workflow the installed release-kit ships.';

/**
 * Runs `release-kit workflow --root <folder>` against an empty world, and gives its exit and the lines this run
 * printed.
 */
const runWorkflow = Effect.fn('runWorkflow')(function* (folder: string) {
  const world = yield* makeWorld();
  const report = yield* emptyReport;
  const run = releaseKit(['workflow', '--root', folder]).pipe(Effect.provideService(Runner, recordedRunner(report)), Effect.provideServiceEffect(Changesets, Changesets.make), withWorldPlatforms(world), Effect.exit);
  const printed = yield* printedBy(run);

  return {
    exit: printed.value,
    lines: printed.logLines,
  };
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('release-kit workflow', (it) => {
  it.effect("writes the workflow it ships as the repository's copy, from any folder of it, and a second run says it already is", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        '.github/workflows/release-kit.yml': 'name: release-kit\n',
        'package.json': {
          name: 'acme',
          private: true,
          workspaces: ['packages/*'],
        },
        'packages/widgets/package.json': {
          name: '@acme/widgets',
          version: '1.0.0',
        },
      }).pipe(Effect.orDie);

      const first = yield* runWorkflow(path.join(root, 'packages', 'widgets'));
      const written = yield* fileSystem.readFileString(path.join(root, '.github', 'workflows', 'release-kit.yml'));
      const shipped = yield* shippedWorkflow();

      assert.isTrue(Exit.isSuccess(first.exit), String(first.exit));
      assert.deepStrictEqual(first.lines, [WROTE]);
      assert.strictEqual(written, shipped);

      const second = yield* runWorkflow(root);

      assert.isTrue(Exit.isSuccess(second.exit), String(second.exit));
      assert.deepStrictEqual(second.lines, [ALREADY]);
    });
  });

  it.effect("writes the copy where a workspace's manifest is malformed, since it reads only the repository's root", () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'package.json': {
          name: 'acme',
          private: true,
          workspaces: ['packages/*'],
        },
        'packages/widgets/package.json': '{ "name": ',
      }).pipe(Effect.orDie);

      const run = yield* runWorkflow(root);

      assert.isTrue(Exit.isSuccess(run.exit), String(run.exit));
      assert.deepStrictEqual(run.lines, [WROTE]);
    });
  });
});
