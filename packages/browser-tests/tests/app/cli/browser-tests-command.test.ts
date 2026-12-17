import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, FileSystem, Layer, Path } from 'effect';
import { Command } from 'effect/cli';

import { browserTestsCommand } from '#src/app/cli/browser-tests-command.ts';
import { commandServices } from '#src/app/cli/command-services.ts';
import { ChecksFailed } from '#src/features/check/model/check-failures.ts';
import { fixtureSite } from '#tests/fixtures/fixture-site.ts';

/**
 * How long a case may run: Playwright starts the fixture site and Chromium for each run.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * The command line, run in this process.
 */
const browserTests = Command.runWith(browserTestsCommand, {
  version: '0.0.0',
});

/**
 * Runs `check` on the fixture site, served on a free port, at one viewport width, with the results in a temporary
 * folder and the given further arguments.
 */
const check = Effect.fn('check')(function* (args: readonly string[]) {
  const site = yield* fixtureSite;
  const output = yield* temporaryDirectory();

  return yield* browserTests(['check', site.url, '--start', site.start, '--output', output, '--viewport', '390', ...args]);
});

// A live clock, since Playwright's run takes real time.
layer(commandServices.pipe(Layer.provideMerge(Layer.merge(NodeServices.layer, NodeHttpClient.layerUndici))), {
  excludeTestServices: true,
})('browser-tests check', (it) => {
  it.effect(
    'passes a page that throws nothing, logs no error, loads every resource and has no axe violation',
    () => {
      return check([]);
    },
    CASE_TIMEOUT,
  );

  it.effect(
    "fails with Playwright's exit code on a page that throws, one with a missing image and one axe faults",
    () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(check(['--page', '/throws', '--page', '/missing-image', '--page', '/inaccessible']));

        assert.instanceOf(failure, ChecksFailed);
        assert.strictEqual(failure.exitCode, 1);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'passes those pages where their problems are ignored and axe is skipped',
    () => {
      return check(['--page', '/throws', '--page', '/missing-image', '--page', '/inaccessible', '--ignore', 'fixture failure', '--ignore', 'missing.png', '--skip-accessibility']);
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'writes a missing baseline with --update-baselines and passes against it afterwards',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const baselines = yield* temporaryDirectory();

        yield* check(['--baselines', baselines, '--update-baselines']);
        yield* check(['--baselines', baselines]);

        const platforms = yield* fileSystem.readDirectory(baselines);
        const hasBaseline = yield* fileSystem.exists(path.join(baselines, ...platforms, '390px', 'home.png'));

        assert.lengthOf(platforms, 1);
        assert.isTrue(hasBaseline);
      });
    },
    CASE_TIMEOUT,
  );
});
