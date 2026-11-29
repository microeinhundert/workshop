import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { Command } from 'effect/cli';

import { captureCommand } from '#src/app/cli/capture-command.ts';
import { verifyCommand } from '#src/app/cli/verify-command.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { capturedHome, siteSpecsStub } from '#tests/helpers/site-specs-stub.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

/**
 * The `capture` command line, run on the given arguments.
 */
const capture = Command.runWith(captureCommand, {
  version: '0.0.0',
});

/**
 * The `verify` command line, run on the given arguments.
 */
const verify = Command.runWith(verifyCommand, {
  version: '0.0.0',
});

/**
 * A capture folder with the baseline and budget of a capture whose pages passed every check.
 */
const capturedFolder = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const siteSpecs = yield* siteSpecsStub(capturedHome([]));

  yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

  return folder;
});

layer(NodeServices.layer)('Verify command', (it) => {
  it.effect('passes when every page matches, passes axe and keeps within the budget', () => {
    return Effect.gen(function* () {
      const folder = yield* capturedFolder();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* verify(['--baseline', folder, '--timings']).pipe(Effect.provideService(SiteSpecs, siteSpecs));
    });
  });

  it.effect('fails with every check a page did not pass', () => {
    return Effect.gen(function* () {
      const folder = yield* capturedFolder();
      const siteSpecs = yield* siteSpecsStub(capturedHome(['color-contrast: .eyebrow']));

      const message = yield* toolFailureMessage(verify(['--baseline', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, 'The Site does not hold to its screenshots, axe or its performance budget:');
      assert.include(message, 'library/home.1280: color-contrast: .eyebrow');
    });
  });

  it.effect('fails when the capture folder has no budget', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      const message = yield* toolFailureMessage(verify(['--baseline', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, 'verify could not finish');
    });
  });
});
