import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Option, Order, Path, pipe, Record, Schema, String } from 'effect';
import { Command } from 'effect/cli';

import { captureCommand, captureFolder, PERFORMANCE_FOLDER, SCREENSHOTS_FOLDER } from '#src/app/cli/capture-command.ts';
import { MODULES_FILE, ModuleSizesFileSchema } from '#src/features/capture/model/bundle-modules.ts';
import { CAPTURE_STATES } from '#src/features/capture/model/capture-states.ts';
import { BUDGET_FILE, PerformanceBudgetFileSchema } from '#src/features/capture/model/performance-budget.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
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
 * Reads the budget file a capture wrote.
 */
const decodeBudget = Schema.decodeEffect(PerformanceBudgetFileSchema);

/**
 * Writes a budget as a budget file holds it.
 */
const encodeBudget = Schema.encodeEffect(PerformanceBudgetFileSchema);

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
      assert.sameMembers([...performance], ['budget.json', 'bundle-modules.json']);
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

      const sizes = yield* Effect.flatMap(fileSystem.readFileString(path.join(folder, PERFORMANCE_FOLDER, MODULES_FILE)), decodeModuleSizes);

      assert.deepStrictEqual(sizes, MODULE_SIZES);
    });
  });

  it.effect('writes the budget of what every state measured and a screenshots folder per state', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const budget = yield* Effect.flatMap(fileSystem.readFileString(path.join(folder, PERFORMANCE_FOLDER, BUDGET_FILE)), decodeBudget);
      const screenshots = yield* fileSystem.readDirectory(path.join(folder, SCREENSHOTS_FOLDER));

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
      const budgetFile = path.join(folder, PERFORMANCE_FOLDER, BUDGET_FILE);

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const measured = yield* Effect.flatMap(fileSystem.readFileString(budgetFile), decodeBudget);

      const stale = yield* encodeBudget({
        ...measured,
        bundle: {
          cssGzipBytes: 1,
          jsGzipBytes: 1,
        },
        loads: {
          ...measured.loads,
          'gone/home': {
            cls: 0,
            fcp: 1,
            lcp: 1,
            tbt: 0,
            ttfb: 1,
          },
        },
      });

      yield* fileSystem.writeFileString(budgetFile, stale);
      yield* fileSystem.makeDirectory(path.join(folder, SCREENSHOTS_FOLDER, 'gone'));
      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const budget = yield* Effect.flatMap(fileSystem.readFileString(budgetFile), decodeBudget);
      const screenshots = yield* fileSystem.readDirectory(path.join(folder, SCREENSHOTS_FOLDER));

      assert.deepStrictEqual(budget.bundle, measured.bundle);
      assert.notInclude(Record.keys(budget.loads), 'gone/home');
      assert.notInclude([...screenshots], 'gone');
    });
  });

  it.effect('captures only the states --state names, leaving the screenshots and budget entries of the other states alone', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));
      yield* fileSystem.writeFileString(path.join(folder, SCREENSHOTS_FOLDER, 'no-key', 'kept.png'), 'kept');
      yield* capture(['--out', folder, '--state', 'library']).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const budget = yield* Effect.flatMap(fileSystem.readFileString(path.join(folder, PERFORMANCE_FOLDER, BUDGET_FILE)), decodeBudget);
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

  it.effect('writes on a state capture the measured totals, the captured state in its place and every other entry as it was, by name', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* fileSystem.makeTempDirectoryScoped();
      const siteSpecs = yield* siteSpecsStub(capturedHome([]));
      const budgetFile = path.join(folder, PERFORMANCE_FOLDER, BUDGET_FILE);

      yield* capture(['--out', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const measured = yield* Effect.flatMap(fileSystem.readFileString(budgetFile), decodeBudget);

      const stale = Record.map(measured.loads, (vitals) => {
        return {
          ...vitals,
          lcp: vitals.lcp + 1000,
        };
      });

      const reversed = pipe(stale, Record.toEntries, Array.reverse, Record.fromEntries);

      const earlier = yield* encodeBudget({
        bundle: {
          cssGzipBytes: 1,
          jsGzipBytes: 1,
        },
        interactions: {},
        loads: reversed,
      });

      yield* fileSystem.writeFileString(budgetFile, earlier);
      yield* capture(['--out', folder, '--state', 'library']).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const budget = yield* Effect.flatMap(fileSystem.readFileString(budgetFile), decodeBudget);
      const keys = Record.keys(budget.loads);

      assert.deepStrictEqual(budget.bundle, measured.bundle);
      assert.deepStrictEqual(budget.loads['library/home'], measured.loads['library/home']);
      assert.deepStrictEqual(Record.remove(budget.loads, 'library/home'), Record.remove(stale, 'library/home'));
      assert.deepStrictEqual(keys, Array.sort(keys, Order.String));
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
