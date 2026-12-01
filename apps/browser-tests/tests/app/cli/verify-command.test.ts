import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';
import { Command } from 'effect/cli';

import { captureCommand } from '#src/app/cli/capture-command.ts';
import { verifyCommand } from '#src/app/cli/verify-command.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { type PlaywrightBehaviour, withPlaywright } from '#tests/helpers/fake-playwright.ts';
import { capturedHome, siteSpecsStub } from '#tests/helpers/site-specs-stub.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

/**
 * The `capture` command line, run on the given arguments.
 */
const capture = (args: readonly string[], ffmpeg: PlaywrightBehaviour = 'installed') => {
  return withPlaywright(
    ffmpeg,
    Command.runWith(captureCommand, {
      version: '0.0.0',
    })(args),
  );
};

/**
 * The `verify` command line, run on the given arguments.
 */
const verify = (args: readonly string[], ffmpeg: PlaywrightBehaviour = 'installed') => {
  return withPlaywright(
    ffmpeg,
    Command.runWith(verifyCommand, {
      version: '0.0.0',
    })(args),
  );
};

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

  it.effect('fails saying the Site was rebuilt, not with a budget overrun, when two builds of a chunk were loaded', () => {
    return Effect.gen(function* () {
      const folder = yield* capturedFolder();

      const siteSpecs = yield* siteSpecsStub(
        capturedHome([], (state) => {
          if (state !== 'no-key') {
            return '/assets/studio-BBBBBBBB.js';
          }

          return '/assets/studio-AAAAAAAA.js';
        }),
      );

      const message = yield* toolFailureMessage(verify(['--baseline', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, 'The Site was rebuilt while the capture ran');
      assert.include(message, 'Do not edit the Site while `capture` or `verify` run');
      assert.notInclude(message, 'over the budget');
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

  it.effect('fails up front, before any spec runs, when the ffmpeg build is missing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* fileSystem.makeTempDirectoryScoped();

      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.die('no spec should run');
      });

      const message = yield* toolFailureMessage(verify(['--baseline', folder], 'missing').pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, 'The ffmpeg build the pinned Playwright records video with is missing');
    });
  });
});
