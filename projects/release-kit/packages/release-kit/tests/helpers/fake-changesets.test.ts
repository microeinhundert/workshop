import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { Array, Effect, Option, Ref, Struct } from 'effect';

import { Changesets } from '#src/shared/api/changesets.ts';
import type { PendingChangeset } from '#src/shared/model/changeset.ts';
import { type FakeWorld, makeWorld } from '#tests/helpers/fake-world.ts';
import { factsOf, writesOf } from '#tests/helpers/release-scenario.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * A changeset that bumps `@acme/widgets` as given.
 */
const widgetsChangeset = (id: string, type: PendingChangeset['releases'][number]['type'], summary: string): PendingChangeset => {
  return {
    id,
    releases: [
      {
        name: '@acme/widgets',
        type,
      },
    ],
    summary,
  };
};

/**
 * A minor and a patch changeset of `@acme/widgets`.
 */
const PENDING: readonly PendingChangeset[] = [widgetsChangeset('flat-widgets', 'minor', 'Widgets fold flat.'), widgetsChangeset('quiet-widgets', 'patch', 'Widgets stop squeaking.')];

/**
 * A world whose checkout has `@acme/widgets` at the given version in `packages/widgets` and {@link PENDING} pending.
 */
const widgetsWorld = (version: string) => {
  return makeWorld((empty) => {
    return Struct.assign(empty, {
      changesets: PENDING,
      workspaces: {
        '@acme/widgets': {
          folder: 'packages/widgets',
          version,
        },
      },
    });
  });
};

/**
 * The Changesets service a run in the world is given.
 */
const changesetsIn = (world: FakeWorld) => {
  return Changesets.use(Effect.succeed).pipe(inWorld(world, 'run-1'));
};

/**
 * Versions the world's pending changesets as one run would, with the given prerelease train's tag.
 */
const versionAll = Effect.fn('versionAll')(function* (world: FakeWorld, prerelease: Option.Option<string>) {
  const changesets = yield* changesetsIn(world);
  const pending = yield* changesets.pending('/repo');

  return yield* changesets.version('/repo', {
    changesets: pending,
    prerelease,
  });
});

/**
 * A row of the stable-bump table: a prerelease version, the bump ending its train, and the version it becomes.
 */
interface StableBumpRow {
  readonly bumpedTo: string;
  readonly type: 'major' | 'minor' | 'patch';
  readonly version: string;
}

layer(NodeServices.layer)('Fake Changesets', (it) => {
  it.effect('reads the pending changesets and plans each named workspace at its largest bump, writing nothing', () => {
    return Effect.gen(function* () {
      const world = yield* widgetsWorld('1.2.3');
      const before = yield* factsOf(world);

      const changesets = yield* changesetsIn(world);

      const pending = yield* changesets.pending('/repo');

      const bumps = yield* changesets.bumps('/repo', {
        changesets: [...pending, widgetsChangeset('docs-only', 'none', 'Docs.')],
        prerelease: Option.none(),
      });

      const after = yield* factsOf(world);
      const writes = yield* writesOf(world);
      assert.deepStrictEqual(pending, PENDING);
      assert.deepStrictEqual(bumps, [
        {
          name: '@acme/widgets',
          newVersion: '1.3.0',
          oldVersion: '1.2.3',
          type: 'minor',
        },
      ]);
      assert.deepStrictEqual(after, before);
      assert.strictEqual(writes, 0);
    });
  });

  it.effect('versions the workspaces, writes each changelog entry by bump and consumes the changesets in one write', () => {
    return Effect.gen(function* () {
      const world = yield* widgetsWorld('1.2.3');

      const versioned = yield* versionAll(world, Option.none());

      const state = yield* Ref.get(world.state);
      const writes = yield* writesOf(world);
      assert.deepStrictEqual(versioned, [
        {
          changelog: unindent`
            ### Minor Changes

            - Widgets fold flat.

            ### Patch Changes

            - Widgets stop squeaking.
          `,
          folder: 'packages/widgets',
          name: '@acme/widgets',
          newVersion: '1.3.0',
          oldVersion: '1.2.3',
          type: 'minor',
        },
      ]);
      assert.deepStrictEqual(state.workspaces['@acme/widgets']?.version, '1.3.0');
      assert.deepStrictEqual(state.changesets, []);
      assert.strictEqual(writes, 1);
    });
  });

  it.effect('makes prerelease versions in a train, counting up within it, and keeps the consumed changesets under pre/', () => {
    return Effect.gen(function* () {
      const world = yield* widgetsWorld('1.2.3');

      const first = yield* versionAll(world, Option.some('beta'));
      const firstState = yield* Ref.get(world.state);
      yield* Ref.update(world.state, (state) => {
        return Struct.assign(state, {
          changesets: [...state.changesets, widgetsChangeset('round-widgets', 'patch', 'Widgets roll.')],
        });
      });
      const second = yield* versionAll(world, Option.some('beta'));

      assert.deepStrictEqual(first[0]?.newVersion, '1.3.0-beta.0');
      assert.deepStrictEqual(Array.map(firstState.changesets, Struct.get('id')), ['pre/flat-widgets', 'pre/quiet-widgets']);
      assert.deepStrictEqual(second[0]?.newVersion, '1.3.0-beta.1');
    });
  });

  it.effect("applies a train's changesets under pre/ when asked to, leaving them out being release-kit's work", () => {
    return Effect.gen(function* () {
      const world = yield* widgetsWorld('1.3.0-beta.0');
      yield* Ref.update(world.state, (state) => {
        return Struct.assign(state, {
          changesets: [widgetsChangeset('pre/flat-widgets', 'minor', 'Widgets fold flat.')],
        });
      });

      const versioned = yield* versionAll(world, Option.some('beta'));

      const state = yield* Ref.get(world.state);
      assert.deepStrictEqual(Array.map(versioned, Struct.get('newVersion')), ['1.3.0-beta.1']);
      assert.deepStrictEqual(state.workspaces['@acme/widgets']?.version, '1.3.0-beta.1');
      assert.deepStrictEqual(Array.map(state.changesets, Struct.get('id')), ['pre/flat-widgets']);
    });
  });

  it.effect("ends a train: versions its changesets under pre/ at the prerelease's stable version and deletes them", () => {
    return Effect.gen(function* () {
      const world = yield* widgetsWorld('1.3.0-beta.1');
      yield* Ref.update(world.state, (state) => {
        return Struct.assign(state, {
          changesets: [widgetsChangeset('pre/flat-widgets', 'minor', 'Widgets fold flat.'), widgetsChangeset('pre/quiet-widgets', 'patch', 'Widgets stop squeaking.')],
        });
      });

      const versioned = yield* versionAll(world, Option.none());

      const state = yield* Ref.get(world.state);
      assert.deepStrictEqual(versioned[0]?.newVersion, '1.3.0');
      assert.deepStrictEqual(state.changesets, []);
    });
  });

  it.effect.each<StableBumpRow>([
    {
      bumpedTo: '2.0.0',
      type: 'major',
      version: '2.0.0-beta.0',
    },
    {
      bumpedTo: '1.4.0',
      type: 'minor',
      version: '1.3.1-beta.0',
    },
    {
      bumpedTo: '2.0.0',
      type: 'major',
      version: '1.3.0-beta.0',
    },
  ])("bumps $version's stable version by $type to $bumpedTo once the train ends, as semver does", ({ bumpedTo, type, version }) => {
    return Effect.gen(function* () {
      const world = yield* widgetsWorld(version);
      yield* Ref.update(world.state, (state) => {
        return Struct.assign(state, {
          changesets: [widgetsChangeset('pre/bump', type, 'Bump.')],
        });
      });

      const versioned = yield* versionAll(world, Option.none());

      assert.deepStrictEqual(versioned[0]?.newVersion, bumpedTo);
    });
  });

  it.effect('fails a changeset that names no workspace of the checkout, naming the package', () => {
    return Effect.gen(function* () {
      const world = yield* widgetsWorld('1.2.3');

      const result = yield* Changesets.use((changesets) => {
        return changesets.bumps('/repo', {
          changesets: [
            {
              id: 'gadgets',
              releases: [
                {
                  name: '@acme/gadgets',
                  type: 'patch',
                },
              ],
              summary: 'Gadgets.',
            },
          ],
          prerelease: Option.none(),
        });
      }).pipe(inWorld(world, 'run-1'), Effect.mapError(Struct.get('message')), Effect.result);

      assertFailure(result, 'Changesets versioned @acme/gadgets, which is not a workspace of the repository.');
    });
  });
});
