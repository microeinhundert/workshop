import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, Ref, String } from 'effect';
import { Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { captureCommand, PERFORMANCE_FOLDER } from '#src/app/cli/capture-command.ts';
import { verifyCommand } from '#src/app/cli/verify-command.ts';
import { BASELINE_FOLDER_VARIABLE } from '#src/features/browser/model/spec-environment.ts';
import { MODULES_FILE } from '#src/features/capture/model/bundle-modules.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { type PlaywrightBehaviour, withPlaywright } from '#tests/helpers/fake-playwright.ts';
import { capturedHome, MODULE_SIZES, siteSpecsStub } from '#tests/helpers/site-specs-stub.ts';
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
 * A capture folder with the screenshots and budget of a capture whose pages passed every check.
 */
const capturedFolder = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const siteSpecs = yield* siteSpecsStub(capturedHome([]));

  yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

  return folder;
});

/**
 * The lines `verify` logged, as text.
 */
const loggedLines = Effect.map(TestConsole.logLines, (lines) => {
  return Array.map(lines, globalThis.String);
});

layer(NodeServices.layer, {
  buildPerTest: true,
})('Verify command', (it) => {
  it.effect('reports every module that grew since the capture, the largest growth first, and still passes on it alone', () => {
    return Effect.gen(function* () {
      const folder = yield* capturedFolder();

      const siteSpecs = yield* siteSpecsStub(
        capturedHome([], {
          sizes: {
            ...MODULE_SIZES,
            'effect/dist/ByteSize.js': 3400,
            'src/app/ui/hydrate-entry.ts': 940,
          },
        }),
      );

      yield* verify(['--references', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const lines = yield* loggedLines;
      const logged = Array.join(lines, '\n');

      assert.include(logged, 'Modules that grew since the capture (bytes of their code before minifying):\neffect/dist/ByteSize.js: new, 3400 B\nsrc/app/ui/hydrate-entry.ts: +40 B (900 B to 940 B)');
    });
  });

  it.effect('says when no module grew since the capture', () => {
    return Effect.gen(function* () {
      const folder = yield* capturedFolder();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* verify(['--references', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const lines = yield* loggedLines;

      const growthLines = Array.filter(lines, String.startsWith('Modules that grew'));

      assert.include(lines, 'No module of the bundle grew since the capture.');
      assert.deepStrictEqual(growthLines, []);
    });
  });

  it.effect('says so when the capture folder holds no module sizes to compare with', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* capturedFolder();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* fileSystem.remove(path.join(folder, PERFORMANCE_FOLDER, MODULES_FILE));
      yield* verify(['--references', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const lines = yield* loggedLines;

      assert.include(lines, `The capture folder holds no ${MODULES_FILE} to compare the bundle's modules with; capture writes it.`);
    });
  });

  it.effect('passes when every page matches, passes axe and keeps within the budget', () => {
    return Effect.gen(function* () {
      const folder = yield* capturedFolder();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* verify(['--references', folder, '--timings']).pipe(Effect.provideService(SiteSpecs, siteSpecs));
    });
  });

  it.effect('compares every state with the screenshots folder of the references', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const folder = yield* capturedFolder();
      const compared = yield* Ref.make<readonly (string | undefined)[]>([]);

      const siteSpecs = yield* siteSpecsStub((spec) => {
        return Effect.andThen(Ref.update(compared, Array.append(spec.variables?.[BASELINE_FOLDER_VARIABLE])), capturedHome([])(spec));
      });

      yield* verify(['--references', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const folders = yield* Ref.get(compared);

      assert.deepStrictEqual(Array.dedupe(folders), [path.join(folder, 'screenshots')]);
    });
  });

  it.effect('fails with every check a page did not pass', () => {
    return Effect.gen(function* () {
      const folder = yield* capturedFolder();
      const siteSpecs = yield* siteSpecsStub(capturedHome(['color-contrast: .eyebrow']));

      const message = yield* toolFailureMessage(verify(['--references', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, 'The Site does not hold to its screenshots, axe or its performance budget:');
      assert.include(message, 'library/home.1280: color-contrast: .eyebrow');
    });
  });

  it.effect('fails saying the Site was rebuilt, not with a budget overrun, when two builds were loaded', () => {
    return Effect.gen(function* () {
      const folder = yield* capturedFolder();

      const siteSpecs = yield* siteSpecsStub(
        capturedHome([], {
          build: (state) => {
            if (state !== 'no-key') {
              return 'BBBBBBBB';
            }

            return 'AAAAAAAA';
          },
        }),
      );

      const message = yield* toolFailureMessage(verify(['--references', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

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

      const message = yield* toolFailureMessage(verify(['--references', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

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

      const message = yield* toolFailureMessage(verify(['--references', folder], 'missing').pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, 'The ffmpeg build the pinned Playwright records video with is missing');
    });
  });
});
