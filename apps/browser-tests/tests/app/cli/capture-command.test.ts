import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Option, Order, Path, pipe, Record, Ref, Schema, String } from 'effect';
import { Command } from 'effect/cli';

import { captureCommand, captureFolder, PERFORMANCE_FOLDER, SCREENSHOTS_FOLDER } from '#src/app/cli/capture-command.ts';
import { CAPTURE_FOLDER_VARIABLE, REFERENCE_FOLDER_VARIABLE } from '#src/features/browser/model/spec-environment.ts';
import { readBudget } from '#src/features/capture/api/budget-files.ts';
import { MODULES_FILE, ModuleSizesFileSchema } from '#src/features/capture/model/bundle-modules.ts';
import { CAPTURE_STATES } from '#src/features/capture/model/capture-states.ts';
import { BUDGET_FOLDER, BUNDLE_FILE, STATE_BUDGETS_FOLDER } from '#src/features/capture/model/performance-budget.ts';
import { type SiteSpec, SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { type PlaywrightBehaviour, withPlaywright } from '#tests/helpers/fake-playwright.ts';
import { capturedHome, failedFor, MODULE_SIZES, siteSpecsStub } from '#tests/helpers/site-specs-stub.ts';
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

/**
 * The performance folder of a capture folder.
 */
const performanceFolder = (path: Path.Path, folder: string) => {
  return path.join(folder, PERFORMANCE_FOLDER);
};

/**
 * The budget folder of a capture folder.
 */
const budgetFolder = (path: Path.Path, folder: string) => {
  return path.join(performanceFolder(path, folder), BUDGET_FOLDER);
};

/**
 * The folder of the state budget files in a capture folder.
 */
const statesFolder = (path: Path.Path, folder: string) => {
  return path.join(budgetFolder(path, folder), STATE_BUDGETS_FOLDER);
};

/**
 * Reads the module sizes file a capture wrote.
 */
const decodeModuleSizes = Schema.decodeEffect(ModuleSizesFileSchema);

layer(NodeServices.layer)('Capture command', (it) => {
  it.effect('writes the screenshots by state, and the budget and module sizes into performance/', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const written = yield* fileSystem.readDirectory(folder);
      const performance = yield* fileSystem.readDirectory(path.join(folder, 'performance'));
      const isStateFolder = yield* fileSystem.exists(path.join(folder, 'screenshots', 'no-key'));

      assert.sameMembers([...written], ['performance', 'screenshots']);
      assert.sameMembers([...performance], ['budget', 'bundle-modules.json']);
      assert.isTrue(isStateFolder);
    });
  });

  it.effect('writes the module sizes of the bundle next to the budget', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const sizes = yield* Effect.flatMap(fileSystem.readFileString(path.join(performanceFolder(path, folder), MODULES_FILE)), decodeModuleSizes);

      assert.deepStrictEqual(sizes, MODULE_SIZES);
    });
  });

  it.effect('writes the budget of what every state measured as a bundle file and a file per state, and a screenshots folder per state', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const budget = yield* readBudget(performanceFolder(path, folder));
      const screenshots = yield* fileSystem.readDirectory(path.join(folder, SCREENSHOTS_FOLDER));
      const budgetFiles = yield* fileSystem.readDirectory(budgetFolder(path, folder));
      const stateFiles = yield* fileSystem.readDirectory(statesFolder(path, folder));

      assert.sameMembers([...budgetFiles], [BUNDLE_FILE, STATE_BUDGETS_FOLDER]);
      assert.sameMembers(
        [...stateFiles],
        Array.map(CAPTURE_STATES, (state) => {
          return `${state.name}.json`;
        }),
      );
      const single = yield* fileSystem.exists(path.join(performanceFolder(path, folder), 'budget.json'));

      assert.isFalse(single);

      assert.deepStrictEqual(
        Record.keys(budget.loads),
        Array.sort(
          Array.map(CAPTURE_STATES, (state) => {
            return `${state.name}/home`;
          }),
          Order.String,
        ),
      );
      assert.sameMembers(
        [...screenshots],
        Array.map(CAPTURE_STATES, (state) => {
          return state.name;
        }),
      );
    });
  });

  it.effect('replaces the whole budget and the screenshots on a capture of every state, leaving nothing of states it no longer captures', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const measured = yield* readBudget(performanceFolder(path, folder));

      yield* fileSystem.writeFileString(path.join(budgetFolder(path, folder), BUNDLE_FILE), '{}');
      yield* fileSystem.writeFileString(path.join(statesFolder(path, folder), 'gone.json'), '{}');
      yield* fileSystem.makeDirectory(path.join(folder, SCREENSHOTS_FOLDER, 'gone'));
      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const budget = yield* readBudget(performanceFolder(path, folder));
      const stateFiles = yield* fileSystem.readDirectory(statesFolder(path, folder));
      const screenshots = yield* fileSystem.readDirectory(path.join(folder, SCREENSHOTS_FOLDER));

      assert.deepStrictEqual(budget, measured);
      assert.notInclude([...stateFiles], 'gone.json');
      assert.notInclude([...screenshots], 'gone');
    });
  });

  it.effect('captures only the states --state names, leaving the screenshots and budget files of the other states alone', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));
      yield* fileSystem.writeFileString(path.join(folder, SCREENSHOTS_FOLDER, 'no-key', 'kept.png'), 'kept');
      yield* capture(['--out', folder, '--state', 'library']).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const budget = yield* readBudget(performanceFolder(path, folder));
      const kept = yield* fileSystem.readFileString(path.join(folder, SCREENSHOTS_FOLDER, 'no-key', 'kept.png'));

      assert.strictEqual(kept, 'kept');
      assert.sameMembers(
        Record.keys(budget.loads),
        Array.map(CAPTURE_STATES, (state) => {
          return `${state.name}/home`;
        }),
      );
    });
  });

  it.effect('writes on a state capture the measured totals and the file of the captured state only, so branches capturing different states change different files', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));
      const noKeyFile = path.join(statesFolder(path, folder), 'no-key.json');
      const libraryFile = path.join(statesFolder(path, folder), 'library.json');

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const bundleFile = path.join(budgetFolder(path, folder), BUNDLE_FILE);
      const bundle = yield* fileSystem.readFileString(bundleFile);
      const library = yield* fileSystem.readFileString(libraryFile);

      yield* fileSystem.writeFileString(bundleFile, 'stale');
      yield* fileSystem.writeFileString(noKeyFile, 'not touched');
      yield* fileSystem.writeFileString(libraryFile, 'replaced');
      yield* capture(['--out', folder, '--state', 'library']).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const bundleAfter = yield* fileSystem.readFileString(bundleFile);
      const noKeyAfter = yield* fileSystem.readFileString(noKeyFile);
      const libraryAfter = yield* fileSystem.readFileString(libraryFile);

      assert.strictEqual(bundleAfter, bundle);
      assert.strictEqual(noKeyAfter, 'not touched');
      assert.strictEqual(libraryAfter, library);
    });
  });

  it.effect('fails when the Site was rebuilt during the capture, leaving the screenshots and the budget as they were', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(rebuiltAfterFirstState);
      const keptScreenshot = path.join(folder, SCREENSHOTS_FOLDER, 'no-key', 'kept.png');
      const keptBudget = path.join(budgetFolder(path, folder), BUNDLE_FILE);

      yield* fileSystem.makeDirectory(path.dirname(keptScreenshot), {
        recursive: true,
      });
      yield* fileSystem.makeDirectory(path.dirname(keptBudget), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(keptScreenshot, 'kept');
      yield* fileSystem.writeFileString(keptBudget, 'kept');

      const message = yield* toolFailureMessage(capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      const files = yield* fileSystem.readDirectory(folder);
      const screenshots = yield* fileSystem.readDirectory(path.join(folder, SCREENSHOTS_FOLDER));
      const screenshot = yield* fileSystem.readFileString(keptScreenshot);
      const budget = yield* fileSystem.readFileString(keptBudget);

      assert.include(message, 'The Site was rebuilt while the capture ran');
      assert.include(message, 'hydrate.js?v=AAAAAAAA: no-key/home');
      assert.include(message, 'hydrate.js?v=BBBBBBBB: ');
      assert.sameMembers([...files], [PERFORMANCE_FOLDER, SCREENSHOTS_FOLDER]);
      assert.deepStrictEqual([...screenshots], ['no-key']);
      assert.strictEqual(screenshot, 'kept');
      assert.strictEqual(budget, 'kept');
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

      assert.isTrue(pipe(folder, String.endsWith('apps/site/tests/browser')));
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
