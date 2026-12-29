import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, String } from 'effect';

import { removeLeakedTypings } from '#src/app/vite/leaked-typings.ts';

/**
 * Lays out a repository with the shell's app at `apps/docs/src/app` and a project's docs app at
 * `projects/alpha/apps/docs`, which builds with the shell's app. React Router writes the route typings of that app
 * below `<project>/.react-router/types/<the app's path relative to the project>`, which climbs out of `.react-router/`
 * into the project's own `src/app/`.
 */
const layOutRepository = Effect.fn('layOutRepository')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const repository = yield* fileSystem.makeTempDirectoryScoped();
  const directory = path.join(repository, 'projects', 'alpha', 'apps', 'docs');
  const appDirectory = path.join(repository, 'apps', 'docs', 'src', 'app');

  yield* Effect.forEach(
    [path.join(directory, 'src', 'app', '+types', 'root.ts'), path.join(directory, 'src', 'app', 'http', '+types', 'llms-index.ts'), path.join(directory, 'src', 'app', 'contribution.ts'), path.join(appDirectory, 'root.tsx')],
    (file) => {
      return fileSystem
        .makeDirectory(path.dirname(file), {
          recursive: true,
        })
        .pipe(Effect.andThen(fileSystem.writeFileString(file, 'text')));
    },
    {
      concurrency: 1,
    },
  );

  return {
    appDirectory,
    directory,
  };
});

layer(NodeServices.layer)('removeLeakedTypings', (it) => {
  it.effect("removes the route typings React Router wrote into the project's sources and keeps everything else", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { appDirectory, directory } = yield* layOutRepository();

      yield* removeLeakedTypings(directory, appDirectory);

      const left = yield* fileSystem.readDirectory(`${directory}/src`, {
        recursive: true,
      });

      const shellKept = yield* fileSystem.exists(`${appDirectory}/root.tsx`);

      assert.deepStrictEqual(Array.sort(left, String.Order), ['app', 'app/contribution.ts', 'app/http']);
      assert.isTrue(shellKept);
    });
  });

  it.effect('succeeds when React Router wrote no typings', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const repository = yield* fileSystem.makeTempDirectoryScoped();

      yield* removeLeakedTypings(`${repository}/projects/alpha/apps/docs`, `${repository}/apps/docs/src/app`);
    });
  });

  it.effect("keeps the typings that lie under the project's .react-router/, where React Router means them to be", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const repository = yield* fileSystem.makeTempDirectoryScoped();
      const directory = `${repository}/apps/docs`;
      const typings = `${directory}/.react-router/types/src/app/+types`;

      yield* fileSystem.makeDirectory(typings, {
        recursive: true,
      });
      yield* removeLeakedTypings(directory, `${directory}/src/app`);

      const kept = yield* fileSystem.exists(typings);

      assert.isTrue(kept);
    });
  });
});
