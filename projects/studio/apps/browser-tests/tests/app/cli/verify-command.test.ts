import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, Ref } from 'effect';
import { Command } from 'effect/cli';

import { verifyCommand } from '#src/app/cli/verify-command.ts';
import { BASELINE_FOLDER_VARIABLE, PAGES_VARIABLE } from '#src/features/browser/model/spec-environment.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { capture } from '#tests/helpers/capture-cli.ts';
import { type PlaywrightBehaviour, withPlaywright } from '#tests/helpers/fake-playwright.ts';
import { capturedHome, siteSpecsStub } from '#tests/helpers/site-specs-stub.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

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
 * A capture folder with the screenshots of a capture whose pages passed every check.
 */
const capturedFolder = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const siteSpecs = yield* siteSpecsStub(capturedHome([]));

  yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

  return folder;
});

layer(NodeServices.layer, {
  buildPerTest: true,
})('Verify command', (it) => {
  it.effect('passes when every page matches, and passes axe', () => {
    return Effect.gen(function* () {
      const folder = yield* capturedFolder();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* verify(['--references', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));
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

  it.effect('verifies only the states --state names', () => {
    return Effect.gen(function* () {
      const folder = yield* capturedFolder();
      const verified = yield* Ref.make<readonly string[]>([]);
      const path = yield* Path.Path;

      const siteSpecs = yield* siteSpecsStub((spec) => {
        return Effect.andThen(Ref.update(verified, Array.append(path.basename(spec.output))), capturedHome([])(spec));
      });

      yield* verify(['--references', folder, '--state', 'library']).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const ran = yield* Ref.get(verified);

      assert.deepStrictEqual(ran, ['library']);
    });
  });

  it.effect('verifies one page of a state, telling its spec which', () => {
    return Effect.gen(function* () {
      const folder = yield* capturedFolder();
      const named = yield* Ref.make<readonly (string | undefined)[]>([]);

      const siteSpecs = yield* siteSpecsStub((spec) => {
        return Effect.andThen(Ref.update(named, Array.append(spec.variables?.[PAGES_VARIABLE])), capturedHome([])(spec));
      });

      yield* verify(['--references', folder, '--state', 'library/home']).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const told = yield* Ref.get(named);

      assert.deepStrictEqual(told, ['home']);
    });
  });

  it.effect('fails on a state that does not exist, before any spec runs', () => {
    return Effect.gen(function* () {
      const folder = yield* capturedFolder();

      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.die('no spec should run');
      });

      const message = yield* toolFailureMessage(verify(['--references', folder, '--state', 'nope/home']).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, 'No such capture state: nope.');
    });
  });

  it.effect('fails on a page the state did not capture', () => {
    return Effect.gen(function* () {
      const folder = yield* capturedFolder();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      const message = yield* toolFailureMessage(verify(['--references', folder, '--state', 'library/nope']).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, 'No such page: library/nope.');
    });
  });

  it.effect('fails with every check a page did not pass', () => {
    return Effect.gen(function* () {
      const folder = yield* capturedFolder();
      const siteSpecs = yield* siteSpecsStub(capturedHome(['color-contrast: .eyebrow']));

      const message = yield* toolFailureMessage(verify(['--references', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, 'The Site does not hold to its screenshots or axe:');
      assert.include(message, 'library/home.1280: color-contrast: .eyebrow');
    });
  });

  it.effect('fails saying the Site was rebuilt when two builds were loaded', () => {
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
