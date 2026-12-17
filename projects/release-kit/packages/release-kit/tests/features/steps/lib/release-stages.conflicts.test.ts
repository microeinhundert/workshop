import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { Array, Effect, Exit, Option, Predicate, Struct } from 'effect';

import { StageIdSchema } from '#src/shared/model/npm-records.ts';
import { makeWorld, type RegistryEntry, RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { factsOf, widgetsRepository, workflowRun } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * Another commit than the one the runs release.
 */
const OTHER_COMMIT = 'badc0de000000000000000000000000000000002';

/**
 * The `shasum` of the tarball the run's build job packs of `@acme/widgets` 1.3.0 from the released commit.
 */
const BUILT_SHASUM = `sha1-@acme/widgets@1.3.0-${RELEASED_COMMIT}`;

/**
 * `@acme/widgets` 1.3.0 staged under `latest` from the given commit, as a tarball of the given `shasum`.
 */
const stagedFrom = (commit: string, shasum: string): RegistryEntry => {
  return {
    distTag: 'latest',
    gitHead: commit,
    integrity: 'sha512-earlier',
    shasum,
    stageId: StageIdSchema.make('stage-earlier'),
    status: 'staged',
  };
};

/**
 * The world's registry holding `@acme/widgets` 1.3.0 as given.
 */
const registryWith = (entry: RegistryEntry) => {
  return {
    '@acme/widgets': {
      '1.3.0': entry,
    },
  };
};

/**
 * The message of the failure a run ended with.
 */
const failureMessage = (exit: Exit.Exit<unknown, unknown>) => {
  return Option.flatMap(Exit.findErrorOption(exit), (error) => {
    if (!Predicate.hasProperty(error, 'message') || !Predicate.isString(error.message)) {
      return Option.none();
    }

    return Option.some(error.message);
  });
};

layer(SCENARIO_SERVICES)('Release stages over facts already there', (it) => {
  it.effect('counts a version staged as the tarball the run built as done', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');

      const world = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          registry: registryWith(stagedFrom(RELEASED_COMMIT, BUILT_SHASUM)),
        });
      });

      const exit = yield* workflowRun(world, configFile, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts.registry['@acme/widgets']?.['1.3.0']?.gitHead, RELEASED_COMMIT);
      assert.deepStrictEqual(facts.tags, {
        'widgets@1.3.0': RELEASED_COMMIT,
      });
      assert.lengthOf(facts.releases, 1);
    });
  });

  it.effect('fails a version staged as another tarball, even from the released commit, naming its shasum', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');

      const world = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          registry: registryWith(stagedFrom(RELEASED_COMMIT, 'sha1-earlier')),
        });
      });

      const exit = yield* workflowRun(world, configFile, 'run-1');

      assertSome(failureMessage(exit), `@acme/widgets@1.3.0 is staged on the registry from a tarball of shasum sha1-earlier, but this run releases commit ${RELEASED_COMMIT}.`);
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts.tags, {});
    });
  });

  it.effect('counts a tag on the released commit as done', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');

      const world = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          registry: registryWith(stagedFrom(RELEASED_COMMIT, BUILT_SHASUM)),
          tags: {
            'widgets@1.3.0': RELEASED_COMMIT,
          },
        });
      });

      const exit = yield* workflowRun(world, configFile, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      const facts = yield* factsOf(world);
      assert.lengthOf(facts.releases, 1);
    });
  });

  it.effect('fails a tag on another commit, naming both commits', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');

      const world = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          registry: registryWith(stagedFrom(RELEASED_COMMIT, BUILT_SHASUM)),
          tags: {
            'widgets@1.3.0': OTHER_COMMIT,
          },
        });
      });

      const exit = yield* workflowRun(world, configFile, 'run-1');

      assertSome(failureMessage(exit), `The tag widgets@1.3.0 points at commit ${OTHER_COMMIT}, but this run releases commit ${RELEASED_COMMIT}.`);
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts.releases, []);
    });
  });

  it.effect('counts a matching GitHub Release on the tag as done and only attaches the tarball', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');

      const world = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          registry: registryWith(stagedFrom(RELEASED_COMMIT, BUILT_SHASUM)),
          releases: [
            {
              assets: [],
              body: 'Written by hand.',
              draft: true,
              id: 41,
              name: 'widgets@1.3.0',
              prerelease: false,
              tag: 'widgets@1.3.0',
            },
          ],
        });
      });

      const exit = yield* workflowRun(world, configFile, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(facts.releases, [
        {
          assets: [
            {
              digest: Option.none(),
              name: 'acme-widgets-1.3.0.tgz',
            },
          ],
          body: 'Written by hand.',
          draft: true,
          id: 41,
          name: 'widgets@1.3.0',
          prerelease: false,
          tag: 'widgets@1.3.0',
        },
      ]);
    });
  });

  it.effect('fails a GitHub Release on the tag that differs, naming both values', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');

      const world = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          registry: registryWith(stagedFrom(RELEASED_COMMIT, BUILT_SHASUM)),
          releases: [
            {
              assets: [],
              body: '',
              draft: true,
              id: 41,
              name: 'widgets@1.3.0',
              prerelease: true,
              tag: 'widgets@1.3.0',
            },
          ],
        });
      });

      const exit = yield* workflowRun(world, configFile, 'run-1');

      assertSome(failureMessage(exit), 'The GitHub Release on widgets@1.3.0 has prerelease true, but this run releases @acme/widgets 1.3.0 with prerelease false.');
    });
  });

  it.effect('fails two GitHub Releases on the tag, naming both, and attaches nothing', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');

      const draft = {
        assets: [],
        body: '',
        draft: true,
        id: 41,
        name: 'widgets@1.3.0',
        prerelease: false,
        tag: 'widgets@1.3.0',
      };

      const world = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          registry: registryWith(stagedFrom(RELEASED_COMMIT, BUILT_SHASUM)),
          releases: [
            draft,
            Struct.assign(draft, {
              id: 42,
            }),
          ],
        });
      });

      const exit = yield* workflowRun(world, configFile, 'run-1');

      const facts = yield* factsOf(world);
      assertSome(failureMessage(exit), 'The tag widgets@1.3.0 has 2 GitHub Releases (41, 42), but a release has one.');
      assert.deepStrictEqual(Array.flatMap(facts.releases, Struct.get('assets')), []);
    });
  });
});
