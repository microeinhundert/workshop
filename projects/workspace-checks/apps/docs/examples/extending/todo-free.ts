import { checkConstructor } from '@microeinhundert/workspace-checks';
import { Array, Effect, Result, Schema, String } from '@microeinhundert/workspace-checks/effect';

/**
 * `todo-free`: every tracked text file below `folder` that still holds a TODO.
 */
export const TODO_FREE = checkConstructor({
  loosenings: (central, local) => {
    if (central.folder !== local.folder) {
      return [`checks ${local.folder} instead of ${central.folder}`];
    }

    return [];
  },
  make: (options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.succeed(
          Array.filterMap(context.files, (file) => {
            if (!String.startsWith(file.path, `${options.folder}/`) || !String.includes(file.text, 'TODO')) {
              return Result.failVoid;
            }

            return Result.succeed({
              fix: 'Do it, or file an issue and remove the TODO.',
              message: `${file.path} holds a TODO.`,
              subject: file.path,
            });
          }),
        );
      },
    };
  },
  name: 'todo-free',
  options: Schema.Struct({
    folder: Schema.NonEmptyString,
  }),
});
