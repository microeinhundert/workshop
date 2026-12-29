import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Array, Effect, Number, Ref, Struct } from 'effect';

import { githubReleaseStep } from '#src/features/steps/lib/github-release-step.ts';
import type { GitHubPort } from '#src/shared/api/github.ts';
import { AssetAlreadyExists } from '#src/shared/model/github-failures.ts';
import type { GitHubRelease, ReleaseAsset } from '#src/shared/model/github-records.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import { type FakeWorld, makeWorld, RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { attachedAsset, halfUploadedAsset } from '#tests/helpers/release-assets.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * The tarball the step attaches.
 */
const TARBALL = 'acme-widgets-1.3.0.tgz';

/**
 * The release of `@acme/widgets` 1.3.0 from {@link RELEASED_COMMIT}.
 */
const RELEASE = {
  commit: RELEASED_COMMIT,
  prerelease: false,
  tag: 'widgets@1.3.0',
  version: '1.3.0',
  workspace: '@acme/widgets',
};

/**
 * The draft on the release's tag with the given assets.
 */
const draftWith = (assets: readonly ReleaseAsset[]): GitHubRelease => {
  return {
    assets,
    body: '',
    draft: true,
    id: 7,
    name: 'widgets@1.3.0',
    prerelease: false,
    tag: 'widgets@1.3.0',
  };
};

/**
 * A world whose draft holds the given assets.
 */
const worldWith = (assets: readonly ReleaseAsset[]) => {
  return makeWorld((empty) => {
    return Struct.assign(empty, {
      releases: [draftWith(assets)],
    });
  });
};

/**
 * Runs the step against a world, with the case's replacements of GitHub's operations:
 * its result, the assets the draft holds afterwards and the number of writes.
 */
const stepIn = Effect.fn('stepIn')(function* (world: FakeWorld, github: Partial<GitHubPort> = {}) {
  const upload = {
    file: '/artifacts/acme-widgets-1.3.0.tgz',
    name: TARBALL,
  };

  const result = yield* githubReleaseStep(RELEASE, upload, 'Notes').pipe(
    inWorld(world, 'run-1', {
      github: {
        uploadAsset: fakeGitHub(world).uploadAsset,
        ...github,
      },
    }),
    Effect.asVoid,
    Effect.mapError(Struct.get('message')),
    Effect.result,
  );

  const state = yield* Ref.get(world.state);

  return {
    assets: Array.flatMap(state.releases, Struct.get('assets')),
    result,
    writes: state.counters.writes,
  };
});

/**
 * GitHub's `releases` of a world that shows the draft without assets the first
 * time, as a probe reads it right before another upload of the same name.
 */
const probedBeforeUpload = Effect.fn('probedBeforeUpload')(function* (world: FakeWorld) {
  const stale = yield* Ref.make(true);

  return (tag: string) => {
    return Effect.flatMap(Ref.getAndSet(stale, false), (first) => {
      if (first) {
        return Effect.succeed([draftWith([])]);
      }

      return fakeGitHub(world).releases(tag);
    });
  };
});

layer(NodeServices.layer)('GitHub Release step', (it) => {
  it.effect('keeps a file GitHub holds whole, and writes nothing', () => {
    return Effect.gen(function* () {
      const world = yield* worldWith([attachedAsset(7, TARBALL)]);

      const { assets, result, writes } = yield* stepIn(world);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(assets, [attachedAsset(7, TARBALL)]);
      assert.strictEqual(writes, 0);
    });
  });

  it.effect.each([
    {
      state: 'starter',
    },
    {
      state: 'open',
    },
  ])('deletes a half-uploaded file (`$state`) and uploads it again', ({ state }) => {
    return Effect.gen(function* () {
      const world = yield* worldWith([
        Struct.assign(halfUploadedAsset(7, TARBALL), {
          state,
        }),
      ]);

      const { assets, result, writes } = yield* stepIn(world);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(assets, [attachedAsset(7, TARBALL)]);
      assert.strictEqual(writes, 2);
    });
  });

  it.effect('counts a file another upload made whole between probe and write as attached', () => {
    return Effect.gen(function* () {
      const world = yield* worldWith([attachedAsset(7, TARBALL)]);

      const { result, writes } = yield* stepIn(world, {
        releases: yield* probedBeforeUpload(world),
      });

      assertSuccess(result, undefined);
      assert.strictEqual(writes, 0);
    });
  });

  it.effect('replaces a file another upload left half between probe and write', () => {
    return Effect.gen(function* () {
      const world = yield* worldWith([halfUploadedAsset(7, TARBALL)]);

      const { assets, result } = yield* stepIn(world, {
        releases: yield* probedBeforeUpload(world),
      });

      assertSuccess(result, undefined);
      assert.deepStrictEqual(assets, [attachedAsset(7, TARBALL)]);
    });
  });

  it.effect('fails where GitHub keeps refusing the name without showing the file whole', () => {
    return Effect.gen(function* () {
      const world = yield* worldWith([]);
      const uploads = yield* Ref.make(0);

      const { result } = yield* stepIn(world, {
        uploadAsset: () => {
          return Effect.andThen(
            Ref.update(uploads, Number.increment),
            Effect.failSync(() => {
              return AssetAlreadyExists.make({
                asset: TARBALL,
              });
            }),
          );
        },
      });

      const tries = yield* Ref.get(uploads);

      assertFailure(result, 'GitHub refused acme-widgets-1.3.0.tgz on the GitHub Release of widgets@1.3.0 twice because a file of that name exists, but does not show it whole.');
      assert.strictEqual(tries, 2);
    });
  });

  it.effect('fails where the release is gone once GitHub refused the name', () => {
    return Effect.gen(function* () {
      const world = yield* worldWith([attachedAsset(7, TARBALL)]);
      const probe = yield* probedBeforeUpload(world);

      const { result } = yield* stepIn(world, {
        releases: (tag) => {
          return Effect.map(
            probe(tag),
            Array.filter((release) => {
              return Array.isReadonlyArrayEmpty(release.assets);
            }),
          );
        },
      });

      assertFailure(result, 'The GitHub Release of widgets@1.3.0 was deleted while acme-widgets-1.3.0.tgz was attached to it.');
    });
  });
});
