import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option, Predicate, String, Struct } from 'effect';
import { Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import type { PagesSource } from '#src/shared/model/github-settings.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { onMaintainersMachine } from '#tests/helpers/release-scenario.ts';
import { seed, settingsOf, setup } from '#tests/helpers/setup-scenario.ts';
import { siteRepository } from '#tests/helpers/site-scenario.ts';

/**
 * release-kit's command tree, run on the given arguments.
 */
const releaseKit = Command.runWith(releaseKitCommand, {
  version: '0.0.0',
});

/**
 * What `status` and `setup` say of a repository without a GitHub Pages site.
 */
const PAGES_OFF = 'GitHub Pages is off for the repository, so the Pages target `@acme/site` has no site to deploy to: turn it on with GitHub Actions as its source (Settings, Pages, Source).';

/**
 * What `status` and `setup` say of a repository whose GitHub Pages site is built from a branch.
 */
const PAGES_FROM_BRANCH = 'GitHub Pages builds the repository’s site from a branch, so the Pages target `@acme/site` cannot deploy to it: set its source to GitHub Actions (Settings, Pages, Source).';

/**
 * The site Project's configuration file and a world whose GitHub Pages site is as given: none, or built by its source.
 */
const siteWorld = Effect.fnUntraced(function* (pages: Option.Option<PagesSource>) {
  const configFile = yield* siteRepository('1.3.0');
  const world = yield* makeWorld();

  yield* seed(world, (state) => {
    return Struct.assign(state, {
      settings: Struct.assign(state.settings, {
        pages,
      }),
    });
  });

  return {
    configFile,
    world,
  };
});

/**
 * A row of the table: the repository's GitHub Pages site, and what `status` and `setup` say of it.
 */
interface PagesRow {
  readonly pages: Option.Option<PagesSource>;
  readonly said: Option.Option<string>;
  readonly title: string;
}

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('release-kit status and setup: GitHub Pages', (it) => {
  it.effect.each<PagesRow>([
    {
      pages: Option.none(),
      said: Option.some(PAGES_OFF),
      title: 'a repository without a GitHub Pages site',
    },
    {
      pages: Option.some('legacy'),
      said: Option.some(PAGES_FROM_BRANCH),
      title: 'a GitHub Pages site built from a branch',
    },
    {
      pages: Option.some('workflow'),
      said: Option.none(),
      title: 'a GitHub Pages site built by GitHub Actions',
    },
  ])('status reports $title for a Pages target', ({ pages, said }) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* siteWorld(pages);

      const exit = yield* releaseKit(['status', '--config', configFile]).pipe(onMaintainersMachine(world));
      const printed = yield* TestConsole.logLines;

      const listed = Array.filter([PAGES_OFF, PAGES_FROM_BRANCH], (message) => {
        return Array.some(printed, (line) => {
          return Predicate.isString(line) && String.includes(line, `- ${message}`);
        });
      });

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(listed, Option.toArray(said));
    });
  });

  it.effect.each<PagesRow>([
    {
      pages: Option.none(),
      said: Option.some(PAGES_OFF),
      title: 'the step that turns GitHub Pages on',
    },
    {
      pages: Option.some('legacy'),
      said: Option.some(PAGES_FROM_BRANCH),
      title: 'the step that makes GitHub Actions the source of GitHub Pages',
    },
  ])('setup names $title, changing no Pages setting', ({ pages, said }) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* siteWorld(pages);

      const exit = yield* setup(world, configFile);
      const lines = yield* TestConsole.logLines;
      const after = yield* settingsOf(world);

      assert.isTrue(Exit.isSuccess(exit));
      assert.include(lines, Option.getOrThrow(said));
      assert.deepStrictEqual(after.pages, pages);
    });
  });
});
