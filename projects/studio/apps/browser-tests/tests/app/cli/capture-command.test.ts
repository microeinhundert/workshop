import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Option, Path, pipe, Ref, String } from 'effect';

import { captureFolder, SCREENSHOTS_FOLDER } from '#src/app/cli/capture-command.ts';
import { CAPTURE_FOLDER_VARIABLE, REFERENCE_FOLDER_VARIABLE } from '#src/features/browser/model/spec-environment.ts';
import { CAPTURE_STATES } from '#src/features/capture/model/capture-states.ts';
import { type SiteSpec, SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { capture } from '#tests/helpers/capture-cli.ts';
import { capturedHome, failedFor, siteSpecsStub } from '#tests/helpers/site-specs-stub.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

/**
 * Specs whose first state loaded one build and the others another, as when the Site rebuilt midway.
 */
const rebuiltAfterFirstState = capturedHome([], {
  build: (state) => {
    if (state !== 'no-key') {
      return 'BBBBBBBB';
    }

    return 'AAAAAAAA';
  },
});

layer(NodeServices.layer)('Capture command', (it) => {
  it.effect('writes a screenshots folder per state', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const screenshots = yield* fileSystem.readDirectory(path.join(folder, SCREENSHOTS_FOLDER));

      assert.sameMembers(
        [...screenshots],
        Array.map(CAPTURE_STATES, (state) => {
          return state.name;
        }),
      );
    });
  });

  it.effect('leaves the port of each Site to a free one unless --port names it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const ports = yield* Ref.make<readonly Option.Option<number>[]>([]);
      const answering = yield* siteSpecsStub(capturedHome([]));

      const siteSpecs = SiteSpecs.of({
        run: (state, port, spec) => {
          return Ref.update(ports, Array.append(port)).pipe(Effect.andThen(answering.run(state, port, spec)));
        },
      });

      yield* capture(['--out', folder, '--state', 'no-key']).pipe(Effect.provideService(SiteSpecs, siteSpecs));
      yield* capture(['--out', folder, '--state', 'no-key', '--port', '5199']).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const used = yield* Ref.get(ports);

      assert.deepStrictEqual(used, [Option.none(), Option.some(5199)]);
    });
  });

  it.effect('replaces the whole screenshots folder on a capture of every state, leaving nothing of states it no longer captures', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));
      yield* fileSystem.makeDirectory(path.join(folder, SCREENSHOTS_FOLDER, 'gone'));
      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const screenshots = yield* fileSystem.readDirectory(path.join(folder, SCREENSHOTS_FOLDER));

      assert.notInclude([...screenshots], 'gone');
    });
  });

  it.effect('captures only the states --state names, leaving the screenshots of the other states alone', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));
      yield* fileSystem.writeFileString(path.join(folder, SCREENSHOTS_FOLDER, 'no-key', 'kept.png'), 'kept');
      yield* capture(['--out', folder, '--state', 'library']).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const kept = yield* fileSystem.readFileString(path.join(folder, SCREENSHOTS_FOLDER, 'no-key', 'kept.png'));

      assert.strictEqual(kept, 'kept');
    });
  });

  it.effect('fails when the Site was rebuilt during the capture, leaving the screenshots as they were', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(rebuiltAfterFirstState);
      const keptScreenshot = path.join(folder, SCREENSHOTS_FOLDER, 'no-key', 'kept.png');

      yield* fileSystem.makeDirectory(path.dirname(keptScreenshot), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(keptScreenshot, 'kept');

      const message = yield* toolFailureMessage(capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      const files = yield* fileSystem.readDirectory(folder);
      const screenshots = yield* fileSystem.readDirectory(path.join(folder, SCREENSHOTS_FOLDER));
      const screenshot = yield* fileSystem.readFileString(keptScreenshot);

      assert.include(message, 'The Site was rebuilt while the capture ran');
      assert.include(message, 'hydrate.js?v=AAAAAAAA: no-key/home');
      assert.include(message, 'hydrate.js?v=BBBBBBBB: ');
      assert.sameMembers([...files], [SCREENSHOTS_FOLDER]);
      assert.deepStrictEqual([...screenshots], ['no-key']);
      assert.strictEqual(screenshot, 'kept');
    });
  });

  it.effect('tells every spec to keep the reference screenshots that still match, and to write the others to the staging folder', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const told = yield* Ref.make<readonly SiteSpec[]>([]);

      const siteSpecs = yield* siteSpecsStub((spec) => {
        return Effect.andThen(Ref.update(told, Array.append(spec)), capturedHome([])(spec));
      });

      yield* capture(['--out', folder, '--state', 'library']).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const specs = yield* Ref.get(told);

      assert.deepStrictEqual(
        Array.map(specs, ({ variables }) => {
          return variables?.[REFERENCE_FOLDER_VARIABLE];
        }),
        [path.join(folder, SCREENSHOTS_FOLDER)],
      );
      assert.include(specs[0]?.variables?.[CAPTURE_FOLDER_VARIABLE], path.join(folder, '.staging-'));
    });
  });

  it.effect('fails naming the states when --state names none', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* fileSystem.makeTempDirectoryScoped();

      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.die('no spec should run');
      });

      const message = yield* toolFailureMessage(capture(['--out', folder, '--state', 'nowhere']).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, 'No such capture state: nowhere.');
    });
  });

  it.effect("fails with the reason a state's spec failed", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* fileSystem.makeTempDirectoryScoped();

      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.succeed(failedFor('the page did not load'));
      });

      const message = yield* toolFailureMessage(capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, 'The capture of no-key failed: the page did not load');
    });
  });

  it.effect("captures into the Site's browser references unless another folder is given", () => {
    return Effect.gen(function* () {
      const folder = yield* captureFolder(Option.none());

      assert.isTrue(pipe(folder, String.endsWith('projects/studio/apps/site/tests/browser')));
    });
  });

  it.effect('fails up front, before any spec runs, when the ffmpeg build is missing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* fileSystem.makeTempDirectoryScoped();

      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.die('no spec should run');
      });

      const message = yield* toolFailureMessage(capture(['--out', folder], 'missing').pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, 'The ffmpeg build the pinned Playwright records video with is missing');
    });
  });
});
