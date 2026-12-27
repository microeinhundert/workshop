import { assert, layer } from '@effect/vitest';
import { DateTime, Effect, FileSystem, Option, Path, Ref, Struct } from 'effect';

import { failureTag, refusalText } from '#tests/helpers/approval-scenario.ts';
import { attach, attachedNames, HANDMADE_NAME, refusedByGitHub, TWO_HANDMADE_CONFIG, waitingProject, withChanges, writeBuilt } from '#tests/helpers/attach-scenario.ts';
import { COMMITTED_AT } from '#tests/helpers/fake-world.ts';
import { writesDuring } from '#tests/helpers/files-run.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * An hour before the commit a world's checkout is on.
 */
const BEFORE_COMMIT = DateTime.subtract(COMMITTED_AT, {
  hours: 1,
});

/**
 * Dates a built file.
 */
const dateBuilt = Effect.fnUntraced(function* (file: string, at: DateTime.Utc) {
  const fileSystem = yield* FileSystem.FileSystem;
  const date = DateTime.toDate(at);

  yield* fileSystem.utimes(file, date, date);
}, Effect.orDie);

layer(SCENARIO_SERVICES)('What release-kit attach asks of the files built by hand', (it) => {
  it.effect('takes a checkout whose only changes are the files of a person themselves', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();
      yield* Ref.update(world.state, withChanges('packages/widgets/dist/widgets/widgets'));

      yield* attach({
        configFile,
        world,
      });

      const names = yield* attachedNames(world);
      assert.deepStrictEqual(names, ['schema.json', HANDMADE_NAME]);
    });
  });

  it.effect('takes a file written in the second the commit was made', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();
      const built = yield* writeBuilt(configFile, 'dist/widgets/widgets');
      yield* dateBuilt(built, COMMITTED_AT);

      yield* attach({
        configFile,
        world,
      });

      const names = yield* attachedNames(world);
      assert.include(names, HANDMADE_NAME);
    });
  });

  it.effect('refuses a build that is older than the released commit', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();
      const built = yield* writeBuilt(configFile, 'dist/widgets/widgets');
      yield* dateBuilt(built, BEFORE_COMMIT);

      const exit = yield* attach({
        configFile,
        world,
      });

      assert.strictEqual(
        refusalText(exit),
        `dist/widgets, which ${HANDMADE_NAME} is made of, was last written on 2026-12-01 08:00 UTC, before the commit of @acme/widgets 1.3.0 (2026-12-01 09:00 UTC), so it was built from something else.\nBuild it again from this checkout, deleting the old one first where the build takes it as up to date, then run the command again.`,
      );
    });
  });

  it.effect('refuses, before attaching any file, what a script left as an earlier commit built it', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject(TWO_HANDMADE_CONFIG);
      const built = yield* writeBuilt(configFile, 'dist/manual.pdf');
      yield* dateBuilt(built, BEFORE_COMMIT);

      yield* Ref.update(
        world.state,
        Struct.assign({
          scriptOutputs: {},
        }),
      );

      const exit = yield* attach({
        configFile,
        world,
      });

      const names = yield* attachedNames(world);
      assert.include(refusalText(exit), '`npm run manual` ran and left it as it was: delete the old one, so that the script writes it anew, then run the command again.');
      assert.deepStrictEqual(names, []);
    });
  });

  it.effect('refuses, before attaching any file, one that was not built', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject(TWO_HANDMADE_CONFIG);
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      yield* fileSystem.remove(path.join(path.dirname(configFile), 'packages/widgets/dist'), {
        recursive: true,
      });

      const exit = yield* attach({
        configFile,
        world,
      });

      const names = yield* attachedNames(world);
      assert.deepStrictEqual(failureTag(exit), Option.some('ReleaseFileRefused'));
      assert.strictEqual(refusalText(exit), `\`dist/widgets\`, which \`${HANDMADE_NAME}\` is packed from, is not there.\nBuild it first, or correct the path in the configuration, then run release-kit again.`);
      assert.deepStrictEqual(names, []);
    });
  });

  it.effect('says that the draft is gone where GitHub refuses the upload because somebody deleted it', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();

      const deleteDraft = Ref.update(
        world.state,
        Struct.assign({
          releases: [],
        }),
      );

      const exit = yield* attach({
        configFile,
        overrides: {
          github: {
            uploadAsset: () => {
              return Effect.andThen(deleteDraft, Effect.fail(refusedByGitHub('GitHub answered 404 to the upload.')));
            },
          },
        },
        world,
      });

      assert.include(refusalText(exit), 'The token sees no GitHub Release on widgets@1.3.0');
    });
  });

  it.effect('says what GitHub answered where it refuses the upload to a draft that is there, starting no run', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();

      const attaching = attach({
        configFile,
        overrides: {
          github: {
            uploadAsset: () => {
              return Effect.fail(refusedByGitHub('GitHub answered 403 to the upload.'));
            },
          },
        },
        world,
      });

      const writes = yield* writesDuring(world, attaching);
      const exit = yield* attaching;

      assert.strictEqual(writes, 0);
      assert.strictEqual(refusalText(exit), 'GitHub answered 403 to the upload.\nUse a token that may do it.');
    });
  });
});
