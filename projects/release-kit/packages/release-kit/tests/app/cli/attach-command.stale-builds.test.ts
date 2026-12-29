import { assert, layer } from '@effect/vitest';
import { Array, Context, type DateTime, Effect, FileSystem, Function, Path, Ref, Result, Struct } from 'effect';

import { refusalText } from '#tests/helpers/approval-scenario.ts';
import { AFTER_COMMIT, attach, attachedNames, BEFORE_COMMIT, dateBuilt, HANDMADE_NAME, waitingProject, withChanges, withTracked, writeBuilt } from '#tests/helpers/attach-scenario.ts';
import { HANDMADE_ARCHIVE, releasing } from '#tests/helpers/person-files.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * A file of the workspace: when it was last written, and whether git tracks it, as the commit has it or changed since.
 */
interface WorkspaceFile {
  readonly file: string;
  readonly git?: 'changed' | 'tracked';
  readonly written: DateTime.Utc;
}

/**
 * The paths from the repository's root of the files git holds in one of the given states.
 */
const pathsOf = (files: readonly WorkspaceFile[], ...states: readonly WorkspaceFile['git'][]) => {
  return Array.filterMap(files, ({ file, git }) => {
    if (!Array.contains(states, git)) {
      return Result.failVoid;
    }

    return Result.succeed(`packages/widgets/${file}`);
  });
};

/**
 * `release-kit attach` of an archive packed from the given entries of a workspace that
 * holds the given files, beside a build made after the commit in `dist/widgets/widgets`
 * where no file takes its place: how it ends, and what is attached.
 */
const attachPacked = Effect.fnUntraced(function* (pack: readonly [string, ...string[]], files: readonly WorkspaceFile[]) {
  const { configFile, world } = yield* waitingProject(
    releasing(
      Struct.assign(HANDMADE_ARCHIVE, {
        pack,
      }),
    ),
  );

  yield* Effect.forEach(
    files,
    Effect.fnUntraced(function* ({ file, written }) {
      const built = yield* writeBuilt(configFile, file);
      yield* dateBuilt(built, written);
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );

  yield* Ref.update(world.state, withTracked(...pathsOf(files, 'changed', 'tracked')));
  yield* Ref.update(world.state, withChanges(...pathsOf(files, 'changed')));

  const exit = yield* attach({
    configFile,
    world,
  });

  return {
    exit,
    names: yield* attachedNames(world),
  };
});

layer(SCENARIO_SERVICES)('How release-kit attach tells a build of an earlier commit', (it) => {
  it.effect.each<{
    readonly files: readonly WorkspaceFile[];
    readonly pack: readonly [string, ...string[]];
    readonly title: string;
  }>([
    {
      files: [
        {
          file: 'CHANGELOG.md',
          git: 'tracked',
          written: BEFORE_COMMIT,
        },
      ],
      pack: ['CHANGELOG.md'],
      title: 'files that are all tracked, whatever their time',
    },
    {
      files: [
        {
          file: 'CHANGELOG.md',
          git: 'tracked',
          written: BEFORE_COMMIT,
        },
      ],
      pack: ['dist/widgets', 'CHANGELOG.md'],
      title: 'a tracked file older than the commit beside a new build',
    },
    {
      files: [
        {
          file: 'dist/widgets/icon.png',
          written: BEFORE_COMMIT,
        },
      ],
      pack: ['dist/widgets'],
      title: 'a new build with a file copied into it that kept its time',
    },
  ])('attaches $title', ({ files, pack }) => {
    return Effect.gen(function* () {
      const { names } = yield* attachPacked(pack, files);

      assert.deepStrictEqual(names, [HANDMADE_NAME]);
    });
  });

  it.effect.each<{
    readonly files: readonly WorkspaceFile[];
    readonly pack: readonly [string, ...string[]];
    readonly stale: string;
    readonly title: string;
  }>([
    {
      files: [
        {
          file: 'dist/widgets/widgets',
          written: BEFORE_COMMIT,
        },
        {
          file: 'CHANGELOG.md',
          git: 'tracked',
          written: AFTER_COMMIT,
        },
      ],
      pack: ['dist/widgets', 'CHANGELOG.md'],
      stale: 'dist/widgets',
      title: 'an old build beside a tracked file the checkout has just written',
    },
    {
      files: [
        {
          file: 'dist/widgets/widgets',
          written: BEFORE_COMMIT,
        },
        {
          file: 'dist/widgets/README.md',
          git: 'tracked',
          written: AFTER_COMMIT,
        },
      ],
      pack: ['dist/widgets'],
      stale: 'dist/widgets',
      title: 'an old build in one folder with a tracked file the checkout has just written',
    },
    {
      files: [
        {
          file: 'dist/helper',
          written: BEFORE_COMMIT,
        },
      ],
      pack: ['dist/widgets', 'dist/helper'],
      stale: 'dist/helper',
      title: 'an old build beside a new one',
    },
    {
      files: [
        {
          file: 'dist/helper',
          git: 'changed',
          written: BEFORE_COMMIT,
        },
      ],
      pack: ['dist/widgets', 'dist/helper'],
      stale: 'dist/helper',
      title: 'an old build of a tracked file, which the commit has otherwise',
    },
  ])('refuses $title', ({ files, pack, stale }) => {
    return Effect.gen(function* () {
      const { exit, names } = yield* attachPacked(pack, files);

      assert.include(refusalText(exit), `${stale}, which ${HANDMADE_NAME} is made of, was last written on 2026-12-01 08:00 UTC, before the commit of @acme/widgets 1.3.0 (2026-12-01 09:00 UTC)`);
      assert.deepStrictEqual(names, []);
    });
  });

  it.effect('refuses an old build that a tracked link leads to', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const { configFile, world } = yield* waitingProject(
        releasing({
          builder: 'person',
          file: 'manual.pdf',
          name: 'manual.pdf',
        }),
      );

      const built = yield* writeBuilt(configFile, 'dist/manual.pdf');
      yield* dateBuilt(built, BEFORE_COMMIT);
      yield* fileSystem.symlink('dist/manual.pdf', path.join(path.dirname(configFile), 'packages/widgets/manual.pdf'));
      yield* Ref.update(world.state, withTracked('packages/widgets/manual.pdf'));

      const exit = yield* attach({
        configFile,
        world,
      });

      assert.include(refusalText(exit), 'manual.pdf, which manual.pdf is made of, was last written on 2026-12-01 08:00 UTC');
    });
  });

  it.effect('refuses an old build that the script put in the place of a tracked file', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject(
        releasing({
          builder: 'person',
          buildScript: 'manual',
          file: 'manual.pdf',
          name: 'manual.pdf',
        }),
      );

      yield* Ref.update(world.state, withTracked('packages/widgets/manual.pdf'));

      const services = yield* Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), Context.pick(FileSystem.FileSystem, Path.Path));

      const copyOld = Effect.gen(function* () {
        const built = yield* writeBuilt(configFile, 'manual.pdf');
        yield* dateBuilt(built, BEFORE_COMMIT);
        yield* Ref.update(world.state, withChanges('packages/widgets/manual.pdf'));
      }).pipe(Effect.provideContext(services));

      const exit = yield* attach({
        configFile,
        overrides: {
          buildScripts: {
            run: Function.constant(copyOld),
          },
        },
        world,
      });

      assert.include(refusalText(exit), 'manual.pdf, which manual.pdf is made of, was last written on 2026-12-01 08:00 UTC');
    });
  });
});
