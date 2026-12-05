import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Match, Option, Path, pipe, String } from 'effect';
import { Command } from 'effect/cli';

import { runCommand } from '#src/app/cli/run-command.ts';
import { synthesizedBrowsersPath } from '#src/features/browser/api/ffmpeg-build.ts';
import { Claude } from '#src/features/claude/api/claude.ts';
import { PullRequests } from '#src/features/pull-request/api/pull-requests.ts';
import { readManifest } from '#src/features/results/api/results-folder.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { packagePath } from '#src/shared/lib/package-paths.ts';
import { type BrowsersPlacement, type PlaywrightBehaviour, withPlaywright } from '#tests/helpers/fake-playwright.ts';
import { checkoutHead, claudeAnswering, documentationPullRequest, pullRequestsOf } from '#tests/helpers/pull-request-stubs.ts';
import { failedFor, PASSED, siteSpecsStub } from '#tests/helpers/site-specs-stub.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

/**
 * The `run` command line, run on the given arguments.
 */
const run = (args: readonly string[], ffmpeg: PlaywrightBehaviour = 'installed', placement: BrowsersPlacement = 'temporary') => {
  return withPlaywright(
    ffmpeg,
    Command.runWith(runCommand, {
      version: '0.0.0',
    })(args),
    placement,
  );
};

/**
 * The `run` command line without a pull request: neither GitHub nor Claude is asked.
 */
const runAlone = (args: readonly string[], siteSpecs: (typeof SiteSpecs)['Service'], placement: BrowsersPlacement = 'temporary') => {
  return run(args, 'installed', placement).pipe(Effect.provideService(SiteSpecs, siteSpecs), Effect.provideService(PullRequests, pullRequestsOf(documentationPullRequest('0000000'))), Effect.provideService(Claude, claudeAnswering({})));
};

/**
 * The verdicts and ids of a manifest's cases, `none` for a manifest that tested nothing.
 */
const verdictsIn = Effect.fnUntraced(function* (folder: string) {
  const manifest = yield* readManifest(folder);

  return Match.value(manifest).pipe(
    Match.discriminatorsExhaustive('kind')({
      cases: ({ cases }) => {
        return Array.map(cases, (result) => {
          return `${result.verdict}: ${result.id}`;
        });
      },
      'nothing-to-test': ({ reason }) => {
        return [`none: ${reason}`];
      },
    }),
  );
});

layer(NodeServices.layer)('Run command', (it) => {
  it.effect('runs the fixed case without a pull request and writes its verdict into the manifest', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const scratch = yield* fileSystem.makeTempDirectoryScoped();
      const results = path.join(scratch, 'results');

      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.succeed(PASSED);
      });

      yield* runAlone(['--results', results], siteSpecs);

      const verdicts = yield* verdictsIn(results);

      assert.lengthOf(verdicts, 1);
      assert.match(verdicts[0] ?? '', /^passed: /u);
    });
  });

  it.effect('keeps the synthesized browsers folder outside the default results folder, which a run refuses or empties', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const results = yield* packagePath('results');
      const browsers = yield* synthesizedBrowsersPath;

      const relative = path.relative(results, browsers);

      assert.isTrue(pipe(relative, String.startsWith('..')) || path.isAbsolute(relative));
    });
  });

  it.effect('runs with the synthesized browsers folder in its default place, and leaves it standing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const scratch = yield* fileSystem.makeTempDirectoryScoped();
      const results = path.join(scratch, 'results');
      const browsers = yield* synthesizedBrowsersPath;

      yield* Effect.addFinalizer(() => {
        return Effect.orDie(
          fileSystem.remove(browsers, {
            force: true,
            recursive: true,
          }),
        );
      });

      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.succeed(PASSED);
      });

      yield* runAlone(['--results', results], siteSpecs, 'default');
      yield* runAlone(['--results', results], siteSpecs, 'default');

      const verdicts = yield* verdictsIn(results);
      const aliased = yield* fileSystem.exists(path.join(browsers, 'ffmpeg-1013', 'ffmpeg-linux'));

      assert.lengthOf(verdicts, 1);
      assert.isTrue(aliased);
    });
  });

  it.effect('keeps the screenshot of a failed case beside the manifest', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const scratch = yield* fileSystem.makeTempDirectoryScoped();
      const results = path.join(scratch, 'results');
      const screenshot = path.join(scratch, 'failure.png');

      yield* fileSystem.writeFileString(screenshot, 'png');

      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.succeed({
          ...failedFor('the library is empty'),
          screenshot: Option.some(screenshot),
        });
      });

      yield* runAlone(['--results', results], siteSpecs);

      const verdicts = yield* verdictsIn(results);
      const files = yield* fileSystem.readDirectory(results);

      assert.match(verdicts[0] ?? '', /^failed: /u);
      assert.isTrue(
        Array.some(files, (file) => {
          return path.extname(file) === '.png';
        }),
      );
    });
  });

  it.effect('refuses a results folder no run wrote', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const results = yield* fileSystem.makeTempDirectoryScoped();

      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.succeed(PASSED);
      });

      yield* fileSystem.writeFileString(path.join(results, 'notes.txt'), 'mine');

      const message = yield* toolFailureMessage(runAlone(['--results', results], siteSpecs));

      assert.include(message, 'holds files but no');
    });
  });

  it.effect("writes Claude's finding that a pull request has nothing to test, without running a spec", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const scratch = yield* fileSystem.makeTempDirectoryScoped();
      const results = path.join(scratch, 'results');
      const head = yield* checkoutHead;

      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.die('no spec should run');
      });

      yield* run(['--results', results, '--pr', '7']).pipe(
        Effect.provideService(SiteSpecs, siteSpecs),
        Effect.provideService(PullRequests, pullRequestsOf(documentationPullRequest(head))),
        Effect.provideService(
          Claude,
          claudeAnswering({
            nothingToTest: 'Only the README changes.',
          }),
        ),
      );

      const verdicts = yield* verdictsIn(results);

      assert.deepStrictEqual(verdicts, ['none: Only the README changes.']);
    });
  });

  it.effect('refuses to plan a pull request the checkout is not at', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const results = yield* fileSystem.makeTempDirectoryScoped();

      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.succeed(PASSED);
      });

      const message = yield* toolFailureMessage(
        run(['--results', results, '--pr', '7']).pipe(Effect.provideService(SiteSpecs, siteSpecs), Effect.provideService(PullRequests, pullRequestsOf(documentationPullRequest('0000000'))), Effect.provideService(Claude, claudeAnswering({}))),
      );

      assert.include(message, "not at pull request #7's head 0000000");
    });
  });

  it.effect('fails up front, before any spec runs, when the ffmpeg build is missing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const results = yield* fileSystem.makeTempDirectoryScoped();

      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.die('no spec should run');
      });

      const message = yield* toolFailureMessage(
        run(['--results', results], 'missing').pipe(Effect.provideService(SiteSpecs, siteSpecs), Effect.provideService(PullRequests, pullRequestsOf(documentationPullRequest('0000000'))), Effect.provideService(Claude, claudeAnswering({}))),
      );

      assert.include(message, 'The ffmpeg build the pinned Playwright records video with is missing');
    });
  });
});
