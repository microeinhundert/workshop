import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Match, Path } from 'effect';
import { Command } from 'effect/cli';

import { e2eCommand } from '#src/app/cli/e2e-command.ts';
import { SiteSpecs } from '#src/features/run/lib/site-specs.ts';
import { type PlaywrightBehaviour, withPlaywright } from '#tests/helpers/fake-playwright.ts';
import { failedFor, PASSED, siteSpecsStub } from '#tests/helpers/site-specs-stub.ts';
import { toolFailureMessage } from '#tests/helpers/tool-failure.ts';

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

layer(NodeServices.layer)('E2e command', (it) => {
  it.effect('passes when every critical flow works', () => {
    return Effect.gen(function* () {
      const siteSpecs = yield* siteSpecsStub(() => {
        return Effect.succeed(PASSED);
      });

      yield* e2e([]).pipe(Effect.provideService(SiteSpecs, siteSpecs));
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
