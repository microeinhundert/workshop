import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, FileSystem, Match, Path, pipe, Predicate, Ref, String } from 'effect';
import { Command } from 'effect/cli';
import { TestClock, TestConsole } from 'effect/testing';

import { e2eCommand } from '#src/app/cli/e2e-command.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { type PlaywrightBehaviour, withPlaywright } from '#tests/helpers/fake-playwright.ts';
import { failedFor, PASSED, siteSpecsStub } from '#tests/helpers/site-specs-stub.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

/**
 * A flow walked by a stubbed run: the Playwright arguments it got and its output folder.
 */
interface KeptRun {
  readonly args: readonly string[];
  readonly output: string;
}

/**
 * The `e2e` command line, run on the given arguments.
 */
const e2e = (args: readonly string[], ffmpeg: PlaywrightBehaviour = 'installed') => {
  return withPlaywright(
    ffmpeg,
    Command.runWith(e2eCommand, {
      version: '0.0.0',
    })(args),
  );
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('E2e command', (it) => {
  it.effect('passes when every critical flow works', () => {
    return Effect.gen(function* () {
      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.succeed(PASSED);
      });

      yield* e2e([]).pipe(Effect.provideService(SiteSpecs, siteSpecs));
    });
  });

  it.effect('prints each flow as it starts, and whether it passed with its time once it ends', () => {
    return Effect.gen(function* () {
      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.as(TestClock.adjust(Duration.seconds(12)), PASSED);
      });

      yield* e2e(['--flow', 'grid']).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const lines = yield* TestConsole.logLines;

      const flowLines = Array.filter(lines, (line) => {
        return Predicate.isString(line) && pipe(line, String.includes(': grid'));
      });

      assert.deepStrictEqual(flowLines, ['Walking: grid', 'Passed: grid in 12s']);
    });
  });

  it.effect('fails with every flow that did not work, by its name', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const siteSpecs = yield* siteSpecsStub(({ output }) => {
        return Effect.succeed(
          Match.value(path.basename(output)).pipe(
            Match.when('library', () => {
              return failedFor('no image');
            }),
            Match.orElse(() => {
              return PASSED;
            }),
          ),
        );
      });

      const message = yield* toolFailureMessage(e2e([]).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, 'library: no image');
    });
  });

  it.effect('walks only the flows --flow names, and rejects a name that is no flow', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const walked = yield* Ref.make<readonly string[]>([]);

      const siteSpecs = yield* siteSpecsStub(({ output }) => {
        return Effect.as(
          Ref.update(walked, (names) => {
            return [...names, path.basename(output)];
          }),
          PASSED,
        );
      });

      yield* e2e(['--flow', 'grid', '--flow', 'groups']).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const walkedFlows = yield* Ref.get(walked);

      assert.deepStrictEqual(walkedFlows, ['grid', 'groups']);

      const message = yield* toolFailureMessage(e2e(['--flow', 'nowhere']).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, 'No such critical flow: nowhere.');
      const walkedAfter = yield* Ref.get(walked);

      assert.deepStrictEqual(walkedAfter, ['grid', 'groups']);
    });
  });

  it.effect('keeps the output of each flow in the --output folder with a trace of a failure, and names it when a flow fails', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fileSystem.makeTempDirectoryScoped();
      const folder = path.join(root, 'kept', 'e2e');
      const runs = yield* Ref.make<readonly KeptRun[]>([]);

      const siteSpecs = yield* siteSpecsStub(({ args = [], output }) => {
        return Effect.as(
          Ref.update(runs, (all) => {
            return [
              ...all,
              {
                args,
                output,
              },
            ];
          }),
          failedFor('no image'),
        );
      });

      const message = yield* toolFailureMessage(e2e(['--flow', 'library', '--output', folder]).pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, 'library: no image');
      const kept = yield* Ref.get(runs);
      const folderExists = yield* fileSystem.exists(folder);

      assert.deepStrictEqual(kept, [
        {
          args: ['--trace', 'retain-on-failure'],
          output: path.join(folder, 'library'),
        },
      ]);
      assert.isTrue(folderExists);
    });
  });

  it.effect('records no trace and keeps nothing without --output', () => {
    return Effect.gen(function* () {
      const argsOfRuns = yield* Ref.make<readonly (readonly string[])[]>([]);

      const siteSpecs = yield* siteSpecsStub(({ args = [] }) => {
        return Effect.as(
          Ref.update(argsOfRuns, (all) => {
            return [...all, args];
          }),
          PASSED,
        );
      });

      yield* e2e(['--flow', 'connect']).pipe(Effect.provideService(SiteSpecs, siteSpecs));

      const recorded = yield* Ref.get(argsOfRuns);

      assert.deepStrictEqual(recorded, [[]]);
    });
  });

  it.effect('fails up front, before any spec runs, when the ffmpeg build is missing', () => {
    return Effect.gen(function* () {
      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.die('no spec should run');
      });

      const message = yield* toolFailureMessage(e2e([], 'missing').pipe(Effect.provideService(SiteSpecs, siteSpecs)));

      assert.include(message, 'The ffmpeg build the pinned Playwright records video with is missing');
    });
  });
});
