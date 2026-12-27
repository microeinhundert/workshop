import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option, Record, Struct } from 'effect';

import type { PendingChangeset } from '#src/shared/model/changeset.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { mergeReleasePullRequest, openTitles, trainRepository, trainWorld } from '#tests/helpers/prerelease-train.ts';
import { releasePrRun } from '#tests/helpers/release-pr-scenario.ts';
import { factsOf, summaryOf, WIDGETS_TRAIN_CONFIG, widgetsRepository, workflowRun, writesOf } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * A minor changeset of widgets.
 */
const FLAT_WIDGETS: PendingChangeset = {
  id: 'flat-widgets',
  releases: [
    {
      name: '@acme/widgets',
      type: 'minor',
    },
  ],
  summary: 'Widgets fold flat.',
};

/**
 * A minor changeset of widgets and a patch changeset of gadgets, pending in the shared `.changeset/`.
 */
const PENDING: readonly PendingChangeset[] = [
  FLAT_WIDGETS,
  {
    id: 'loud-gadgets',
    releases: [
      {
        name: '@acme/gadgets',
        type: 'patch',
      },
    ],
    summary: 'Gadgets click.',
  },
];

/**
 * The widgets Project once its train ended: its configuration without `prerelease`.
 */
const WIDGETS_STABLE_CONFIG = Struct.omit(WIDGETS_TRAIN_CONFIG, ['prerelease']);

/**
 * The registry's versions by package, as the world's facts hold them.
 */
type RegistryFacts = {
  readonly [Name in string]: {
    readonly [Version in string]: {
      readonly distTag: string;
      readonly status: string;
    };
  };
};

/**
 * The registry's versions as rows of package, version, dist-tag and status.
 */
const registryOf = (registry: RegistryFacts) => {
  return Array.flatMap(Record.toEntries(registry), ([name, versions]) => {
    return Array.map(Record.toEntries(versions), ([version, entry]) => {
      return [name, version, entry.distTag, entry.status];
    });
  });
};

layer(SCENARIO_SERVICES)('Release stages in a prerelease train', (it) => {
  it.effect("releases the train's Project as prereleases into the train's lane while a Project sharing `.changeset/` releases stable versions", () => {
    return Effect.gen(function* () {
      const repository = yield* trainRepository();
      const world = yield* trainWorld(PENDING);

      yield* releasePrRun(world, repository.widgets, 'widgets-pr');
      const widgetsTitles = yield* openTitles(world);
      yield* mergeReleasePullRequest(world, repository.root, 'widgets');
      yield* releasePrRun(world, repository.gadgets, 'gadgets-pr');
      const gadgetsTitles = yield* openTitles(world);
      yield* mergeReleasePullRequest(world, repository.root, 'gadgets');
      const widgetsRun = yield* workflowRun(world, repository.widgets, 'widgets-run');
      const gadgetsRun = yield* workflowRun(world, repository.gadgets, 'gadgets-run');

      const facts = yield* factsOf(world);
      assert.deepStrictEqual([widgetsTitles, gadgetsTitles], [['chore(release): widgets (next): @acme/widgets 1.3.0-next.0'], ['chore(release): gadgets: @acme/gadgets 2.0.1']]);
      assert.deepStrictEqual(Array.map(facts.changesets, Struct.get('id')), ['pre/flat-widgets']);
      assert.deepStrictEqual([Exit.isSuccess(widgetsRun), Exit.isSuccess(gadgetsRun)], [true, true]);
      assert.deepStrictEqual(registryOf(facts.registry), [
        ['@acme/gadgets', '2.0.0', 'latest', 'published'],
        ['@acme/gadgets', '2.0.1', 'latest', 'staged'],
        ['@acme/widgets', '1.2.0', 'latest', 'published'],
        ['@acme/widgets', '1.3.0-next.0', 'next', 'staged'],
      ]);
      assert.deepStrictEqual(
        Array.map(facts.releases, (release) => {
          return [release.tag, release.prerelease];
        }),
        [
          ['widgets@1.3.0-next.0', true],
          ['gadgets@2.0.1', false],
        ],
      );
    });
  });

  it.effect("ends the train once `prerelease` is removed: the next release pull request versions the train's changesets at the stable version", () => {
    return Effect.gen(function* () {
      const train = yield* trainRepository();
      const world = yield* trainWorld([FLAT_WIDGETS]);
      yield* releasePrRun(world, train.widgets, 'train-pr');
      yield* mergeReleasePullRequest(world, train.root, 'widgets');
      yield* releasePrRun(world, train.widgets, 'quiet-pr');
      const ended = yield* trainRepository(WIDGETS_STABLE_CONFIG);

      yield* releasePrRun(world, ended.widgets, 'stable-pr');

      const titles = yield* openTitles(world);
      const quiet = yield* summaryOf(world, 'quiet-pr');
      yield* mergeReleasePullRequest(world, ended.root, 'widgets');
      const facts = yield* factsOf(world);
      assert.include(quiet, 'No release pull request');
      assert.deepStrictEqual(titles, ['chore(release): widgets: @acme/widgets 1.3.0']);
      assert.deepStrictEqual(facts.changesets, []);
      assert.deepStrictEqual(facts.workspaces['@acme/widgets']?.version, '1.3.0');
    });
  });

  it.effect('refuses a train for an npm target with no stable version on the registry, writing nothing', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.0.0-next.0', WIDGETS_TRAIN_CONFIG);
      const world = yield* makeWorld();

      const exit = yield* workflowRun(world, configFile, 'run-1');

      const writes = yield* writesOf(world);
      const failure = exit.pipe(Exit.findErrorOption, Option.getOrThrow);
      assert.strictEqual(writes, 0);
      assert.strictEqual(failure._tag, 'PlanRefused');
      assert.include(failure.message, '`@acme/widgets` has no stable version on the registry');
    });
  });
});
