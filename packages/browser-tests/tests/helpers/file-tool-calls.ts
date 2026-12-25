import { hermeticGit } from '@microeinhundert/git/testing';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, type Schema, Stream } from 'effect';

import { fileToolHandlers } from '#src/features/claude/api/file-tool-handlers.ts';
import { FileTools } from '#src/features/claude/model/file-tools.ts';

/**
 * The first bytes of every PNG file.
 */
const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * A checkout with a page component and a screenshot, and an empty scratch folder next to it.
 */
export const makeFolders = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const checkout = yield* temporaryDirectory({
    'site/src/library.tsx': 'export const title = "Your library starts here.";\n',
  });

  const scratch = yield* temporaryDirectory({
    'pull-request.md': '# Show the library\n',
  });

  yield* fileSystem.writeFile(path.join(scratch, 'failure.png'), PNG_SIGNATURE);

  return {
    checkout,
    scratch,
  };
});

/**
 * Calls one file tool as Claude would, with the handlers of a task over the given folders, and returns its result. Its
 * git is hermetic, so a `GIT_DIR` that a hook running the tests sets does not answer for the folders.
 */
export const callTool = Effect.fnUntraced(function* (
  folders: {
    readonly checkout: string;
    readonly scratch: string;
  },
  name: keyof typeof FileTools.tools,
  params: Schema.Json,
) {
  /**
   * The call, with handlers built inside it, so their git is the hermetic one.
   */
  const call = Effect.gen(function* () {
    const handlers = yield* fileToolHandlers(folders);
    const toolkit = yield* Effect.provide(FileTools, handlers);
    const results = yield* Effect.flatMap(toolkit.handle(name, params), Stream.runCollect);

    return yield* Effect.fromOption(Array.last(results));
  });

  return yield* hermeticGit(call);
});
