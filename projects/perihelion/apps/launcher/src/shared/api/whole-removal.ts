import { causeProblem, systemFailure } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Layer } from 'effect';

/**
 * How a folder is removed with all it holds, where it exists.
 */
interface WholeRemoval {
  readonly force: true;
  readonly recursive: true;
}

/**
 * Removes a folder, as `rm` of Node's own files does.
 */
type RemovesFolder = (folder: string, options: WholeRemoval) => Promise<void>;

/**
 * Removes a folder with all it holds by the given function, and fails as a file system does.
 */
const removeWhole = (removeFolder: RemovesFolder, folder: string) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return systemFailure({
        cause,
        description: causeProblem(cause),
        method: 'remove',
        module: 'FileSystem',
        pathOrDescriptor: folder,
      });
    },
    try: () => {
      return removeFolder(folder, {
        force: true,
        recursive: true,
      });
    },
  });
};

/**
 * The files of the machine, whose folders are removed by the given function. Electron has Node take each `app.asar` for
 * a folder, so what Node removes of an app that is made with Electron, as the Launcher is, stops at its archive, and
 * the rest of the app stays. Everything else stays Node's, which also reads what lies in the Launcher's own archive,
 * and so does one removal: Node removes a folder of `makeTempDirectoryScoped` at the end of its scope, since that
 * method holds Node's own removal and not the `remove` given here. So no app that is made with Electron goes into such
 * a folder.
 */
export const wholeRemovalLayer = (removeFolder: RemovesFolder) => {
  return Layer.effect(
    FileSystem.FileSystem,
    Effect.map(FileSystem.FileSystem, (fileSystem) => {
      return FileSystem.FileSystem.of({
        ...fileSystem,
        remove: (path, options) => {
          if (options?.recursive === true && options.force === true) {
            return removeWhole(removeFolder, path);
          }

          return fileSystem.remove(path, options);
        },
      });
    }),
  );
};
