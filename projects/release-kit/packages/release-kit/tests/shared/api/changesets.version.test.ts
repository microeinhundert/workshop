import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { git } from '@microeinhundert/git/testing';
import { readJson } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, FileSystem, Option, Path } from 'effect';

import { Changesets } from '#src/shared/api/changesets.ts';
import { CHANGESETS_REPOSITORY, committedRepository, existing, pendingOf, stableRequest } from '#tests/helpers/changesets-repository.ts';

/**
 * Each case starts git and npm processes, which can take more than five seconds while other packages build.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(30));

/**
 * The text of a file below the root.
 */
const textIn = Effect.fn('textIn')(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(root, file));
});

// A live clock, since the cases run git and npm, whose timeouts only a real clock fires.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('Changesets versioning', (it) => {
  it.effect(
    'versions only the given changesets: manifest, changelog entry, consumed files deleted, others kept',
    () => {
      return Effect.gen(function* () {
        const root = yield* committedRepository(CHANGESETS_REPOSITORY);
        const service = yield* Changesets.make;
        const own = yield* pendingOf(root, ['brave-cats', 'quiet-owls']);

        const released = yield* service.version(root, stableRequest(own));

        const commit = yield* git(root, ['rev-parse', '--short=7', 'HEAD']);
        const manifest = yield* readJson(root, 'packages/widgets/package.json');
        const files = yield* existing(root, ['.changeset/brave-cats.md', '.changeset/quiet-owls.md', '.changeset/calm-dogs.md']);

        assert.deepStrictEqual(released, [
          {
            changelog: `### Minor Changes\n\n- ${commit}: Widgets spin.`,
            folder: 'packages/widgets',
            name: '@acme/widgets',
            newVersion: '1.1.0',
            oldVersion: '1.0.0',
            type: 'minor',
          },
        ]);
        assert.deepInclude(manifest, {
          version: '1.1.0',
        });
        assert.deepStrictEqual(files, [false, false, true]);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    "runs each versioned workspace's `version` script after its version is applied",
    () => {
      return Effect.gen(function* () {
        const root = yield* committedRepository(CHANGESETS_REPOSITORY);
        const service = yield* Changesets.make;
        const own = yield* pendingOf(root, ['brave-cats']);

        yield* service.version(root, stableRequest(own));

        const stamped = yield* textIn(root, 'packages/widgets/VERSION');

        assert.strictEqual(stamped, '1.1.0');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    "refreshes npm's `package-lock.json` with each workspace's new version, so that `npm ci` takes the result",
    () => {
      return Effect.gen(function* () {
        const root = yield* committedRepository(CHANGESETS_REPOSITORY);
        const service = yield* Changesets.make;
        const own = yield* pendingOf(root, ['brave-cats']);

        yield* service.version(root, stableRequest(own));

        const lockfile = yield* readJson(root, 'package-lock.json');

        assert.nestedPropertyVal(lockfile, 'packages.packages/widgets.version', '1.1.0');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    "versions a prerelease train's changesets at the train's tag, moving them to `.changeset/pre/`",
    () => {
      return Effect.gen(function* () {
        const root = yield* committedRepository(CHANGESETS_REPOSITORY);
        const service = yield* Changesets.make;
        const own = yield* pendingOf(root, ['brave-cats']);

        const released = yield* service.version(root, {
          changesets: own,
          prerelease: Option.some('next'),
        });

        const files = yield* existing(root, ['.changeset/brave-cats.md', '.changeset/pre/brave-cats.md']);

        // A prerelease leaves the dependent's `^1.0.0`, so the dependent joins the train too.
        assert.deepStrictEqual(
          Array.map(released, (release) => {
            return [release.name, release.newVersion];
          }),
          [
            ['@acme/widgets', '1.1.0-next.0'],
            ['@acme/gadgets', '2.0.1-next.0'],
          ],
        );
        assert.deepStrictEqual(files, [false, true]);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    "writes a summary's blank lines empty, not as the changelog module's two-space indentation",
    () => {
      return Effect.gen(function* () {
        const root = yield* committedRepository({
          ...CHANGESETS_REPOSITORY,
          '.changeset/brave-cats.md': unindent`
            ---
            '@acme/widgets': minor
            ---

            Widgets spin.

            **New**

            - They spin both ways.
          `,
        });

        const service = yield* Changesets.make;
        const own = yield* pendingOf(root, ['brave-cats']);

        const [released] = yield* service.version(root, stableRequest(own));
        const changelog = yield* textIn(root, 'packages/widgets/CHANGELOG.md');
        const commit = yield* git(root, ['rev-parse', '--short=7', 'HEAD']);

        assert.notMatch(changelog, /^[ \t]+$/mu);
        assert.strictEqual(released?.changelog, `### Minor Changes\n\n- ${commit}: Widgets spin.\n\n  **New**\n\n  - They spin both ways.`);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'fails naming the workspace when its `version` script fails',
    () => {
      return Effect.gen(function* () {
        const root = yield* committedRepository({
          ...CHANGESETS_REPOSITORY,
          'packages/widgets/stamp.mjs': "console.error('no stamp');\nprocess.exit(3);\n",
        });

        const service = yield* Changesets.make;
        const own = yield* pendingOf(root, ['brave-cats']);

        const failure = yield* service.version(root, stableRequest(own)).pipe(Effect.flip);

        assert.strictEqual(failure._tag, 'ChangesetsFailed');
        assert.include(failure.message, '`version` script of @acme/widgets exited with 3');
        assert.include(failure.message, 'no stamp');
      });
    },
    CASE_TIMEOUT,
  );
});
