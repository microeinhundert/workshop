import { checkConstructor, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, FileSystem, Path } from 'effect';

/**
 * How to fix a missing README.
 */
const FIX = 'Add a README.md that says what the workspace is and how to work on it, as docs/conventions/documentation.md#the-parts-of-a-readme lays out.';

/**
 * Builds the `workspace-readmes` Check: every workspace package holds a
 * `README.md` in its folder, and it reports each one that lacks it, by its folder.
 */
export const WORKSPACE_READMES_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: Effect.fnUntraced(function* (context) {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;

        const silent = yield* Effect.filter(
          context.workspaces,
          ({ folder }) => {
            return Effect.map(fileSystem.exists(path.join(context.root, folder, 'README.md')), (exists) => {
              return !exists;
            });
          },
          {
            concurrency: 1,
          },
        );

        return Array.map(silent, ({ folder }) => {
          return {
            fix: FIX,
            message: `The workspace ${folder} has no README.md.`,
            subject: folder,
          };
        });
      }),
    };
  },
  name: 'workspace-readmes',
  options: NoOptionsSchema,
});
