import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';
import { ChildProcess } from 'effect/process';

import type { InnerPath } from '#src/features/version-list/model/version.ts';

/**
 * What the archive of a stand-in for a packaged Version holds.
 */
interface PackedContent {
  readonly files: FileTree;
  /**
   * The name of the archive's file.
   */
  readonly name: string;
  /**
   * The program that starts the Version, which the files may leave out.
   */
  readonly program: InnerPath;
}

/**
 * Makes the program of a stand-in executable, with a link to it beside its folder, where the stand-in has one.
 */
const completeProgram = Effect.fnUntraced(function* (content: string, inner: InnerPath) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const program = path.join(content, inner);
  const hasProgram = yield* fileSystem.exists(program);

  if (hasProgram) {
    const folder = path.dirname(program);

    yield* fileSystem.chmod(program, 0o755);
    yield* fileSystem.symlink(path.join(path.basename(folder), path.basename(program)), path.join(path.dirname(folder), 'Current'));
  }
});

/**
 * The `.tar.gz` of a stand-in for a packaged Version, in a folder of its own: the given files, with the program
 * executable and a link `Current` to it beside the program's folder, as an app bundle of macOS holds links.
 */
export const packedArchive = Effect.fnUntraced(function* ({ files, name, program }: PackedContent) {
  const path = yield* Path.Path;
  const content = yield* temporaryDirectory(files);
  const folder = yield* temporaryDirectory();
  const file = path.join(folder, name);

  yield* completeProgram(content, program);
  yield* runProcess(
    ChildProcess.make('/usr/bin/tar', ['-czf', file, '-C', content, '.'], {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  return file;
});
