import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, pipe, Record, String } from 'effect';

/**
 * A package with one source file, in a repository root of its own, and `tooling/pack/` for the kit's build module.
 */
export const kitPackage = Effect.fnUntraced(function* (
  files: {
    readonly [key: string]: string;
  } = {},
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'package.json': '{"workspaces": ["packages/*"]}\n',
    'src/app/cli.ts': 'export {};\n',
    'tooling/pack/.keep': '',
    ...files,
  });

  const executables = pipe(Record.keys(files), Array.filter(String.startsWith('bin/')));

  yield* Effect.forEach(
    executables,
    (file) => {
      return fileSystem.chmod(path.join(root, file), 0o755);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return root;
});
