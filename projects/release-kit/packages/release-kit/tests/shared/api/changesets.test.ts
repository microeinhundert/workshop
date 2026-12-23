import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { Array, Effect, Option, Predicate, Struct } from 'effect';

import { Changesets } from '#src/shared/api/changesets.ts';
import { ChangesetsPreStateSchema, type PendingChangeset } from '#src/shared/model/changeset.ts';
import { CHANGESETS_REPOSITORY, committedRepository, existing, pendingOf, stableRequest } from '#tests/helpers/changesets-repository.ts';

/**
 * The pending changesets of the fixture repository, as Changesets reads them.
 */
const PENDING: readonly PendingChangeset[] = [
  {
    id: 'brave-cats',
    releases: [
      {
        name: '@acme/widgets',
        type: 'minor',
      },
    ],
    summary: 'Widgets spin.',
  },
  {
    id: 'calm-dogs',
    releases: [
      {
        name: '@acme/gadgets',
        type: 'patch',
      },
    ],
    summary: 'Gadgets click.',
  },
  {
    id: 'quiet-owls',
    releases: [],
    summary: 'Nothing to release.',
  },
];

// A live clock, since the cases run git and npm, whose timeouts only a real clock fires.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Changesets', (it) => {
  it.effect('reads every pending changeset of `.changeset/`, an empty one included, leaving its README out', () => {
    return Effect.gen(function* () {
      const root = yield* committedRepository(CHANGESETS_REPOSITORY);
      const service = yield* Changesets.make;

      const pending = yield* service.pending(root);

      assert.deepStrictEqual(pending, PENDING);
    });
  });

  it.effect('reads no changeset in a repository without `.changeset/`', () => {
    return Effect.gen(function* () {
      const root = yield* committedRepository(Struct.pick(CHANGESETS_REPOSITORY, ['package.json', 'packages/widgets/package.json']));
      const service = yield* Changesets.make;

      const pending = yield* service.pending(root);

      assert.deepStrictEqual(pending, []);
    });
  });

  it.effect("reads Changesets' own pre mode from `.changeset/pre.json`, none without it", () => {
    return Effect.gen(function* () {
      const plain = yield* committedRepository(CHANGESETS_REPOSITORY);

      const entered = yield* committedRepository({
        ...CHANGESETS_REPOSITORY,
        '.changeset/pre.json': {
          changesets: [],
          initialVersions: {
            '@acme/widgets': '1.0.0',
          },
          mode: 'pre',
          tag: 'beta',
        },
      });

      const service = yield* Changesets.make;

      const none = yield* service.preState(plain);
      const found = yield* service.preState(entered);

      assert.deepStrictEqual(none, Option.none());
      assert.deepStrictEqual(
        found,
        Option.some(
          ChangesetsPreStateSchema.make({
            mode: 'pre',
            tag: 'beta',
          }),
        ),
      );
    });
  });

  it.effect('fails naming the file when `.changeset/pre.json` is not a pre state', () => {
    return Effect.gen(function* () {
      const root = yield* committedRepository({
        ...CHANGESETS_REPOSITORY,
        '.changeset/pre.json': 'not json',
      });

      const service = yield* Changesets.make;

      const failure = yield* service.preState(root).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ChangesetsFailed');
      assert.include(failure.message, '`.changeset/pre.json`');
      assert.include(failure.fix, 'Delete `.changeset/pre.json`');
    });
  });

  it.effect('fails with a fix of its own when `.changeset/pre.json` cannot be read, never asking to delete it', () => {
    return Effect.gen(function* () {
      const root = yield* committedRepository({
        ...CHANGESETS_REPOSITORY,
        '.changeset/pre.json/README.md': 'A folder where the file should be.',
      });

      const service = yield* Changesets.make;

      const failure = yield* service.preState(root).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ChangesetsFailed');
      assert.include(failure.message, '`.changeset/pre.json` could not be read');
      assert.notInclude(failure.fix, 'Delete');
      assert.include(failure.fix, 'readable');
    });
  });

  it.effect('lists the bumps of the given changesets, writing nothing', () => {
    return Effect.gen(function* () {
      const root = yield* committedRepository(CHANGESETS_REPOSITORY);
      const service = yield* Changesets.make;
      const own = yield* pendingOf(root, ['brave-cats']);

      const bumps = yield* service.bumps(root, stableRequest(own));

      const kept = yield* existing(root, ['.changeset/brave-cats.md']);

      assert.deepStrictEqual(bumps, [
        {
          name: '@acme/widgets',
          newVersion: '1.1.0',
          oldVersion: '1.0.0',
          type: 'minor',
        },
      ]);
      assert.deepStrictEqual(kept, [true]);
    });
  });

  it.effect('lists a dependent a major bump takes out of its range', () => {
    return Effect.gen(function* () {
      const root = yield* committedRepository(CHANGESETS_REPOSITORY);
      const service = yield* Changesets.make;

      const bumps = yield* service.bumps(
        root,
        stableRequest([
          {
            id: 'loud-bees',
            releases: [
              {
                name: '@acme/widgets',
                type: 'major',
              },
            ],
            summary: 'Widgets break.',
          },
        ]),
      );

      assert.deepStrictEqual(
        Array.map(bumps, (bump) => {
          return [bump.name, bump.newVersion];
        }),
        [
          ['@acme/widgets', '2.0.0'],
          ['@acme/gadgets', '2.0.1'],
        ],
      );
    });
  });

  it.effect("fails naming the problem when Changesets' configuration is invalid", () => {
    return Effect.gen(function* () {
      const root = yield* committedRepository({
        ...CHANGESETS_REPOSITORY,
        '.changeset/config.json': {
          access: 'everyone',
        },
      });

      const service = yield* Changesets.make;

      const failure = yield* service.bumps(root, stableRequest([])).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ChangesetsFailed');
      assert.include(failure.message, 'access');
    });
  });

  it.effect('fails naming the changeset when a changeset names a package the repository does not have', () => {
    return Effect.gen(function* () {
      const root = yield* committedRepository(CHANGESETS_REPOSITORY);
      const service = yield* Changesets.make;

      const failure = yield* service
        .bumps(
          root,
          stableRequest([
            {
              id: 'odd-ants',
              releases: [
                {
                  name: '@acme/sprockets',
                  type: 'patch',
                },
              ],
              summary: 'Sprockets.',
            },
          ]),
        )
        .pipe(Effect.flip);

      assertTrue(Predicate.isTagged(failure, 'ChangesetsFailed'));
      assertTrue(Predicate.isError(failure.cause));
      assert.include(failure.message, 'odd-ants');
      assert.include(failure.message, failure.cause.message);
    });
  });
});
