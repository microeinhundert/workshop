import { checkConstructor, NoOptionsSchema, type TextFile } from '@microeinhundert/workspace-checks';
import { Array, Effect, Function, Option, String } from 'effect';

/**
 * The kit launcher every kit's stand-in runs, as kit-foundation holds it; each kit ships a copy in its `bin/`, since a
 * published kit installs without kit-foundation.
 */
const LAUNCHER = 'packages/kit-foundation/src/app/kit-launcher.mjs';

/**
 * The file name of a kit's copy of the launcher.
 */
const COPY_NAME = '/bin/kit-launcher.mjs';

/**
 * The import of the launcher in a kit's stand-in.
 */
const LAUNCHER_IMPORT = '#bin/kit-launcher.mjs';

/**
 * A module of a `bin/` folder, the folder a kit's committed stand-in sits in.
 */
const BIN_MODULE = /\/bin\/[^/]+\.mjs$/u;

/**
 * The findings of one file against the launcher's text: a copy that differs from it, or a stand-in that runs the
 * launcher with no copy beside it.
 */
const fileFindings = (launcher: string, paths: readonly string[]) => {
  return ({ path, text }: TextFile) => {
    if (String.endsWith(path, COPY_NAME)) {
      if (text === launcher) {
        return [];
      }

      return [
        {
          fix: `Change ${LAUNCHER}, never a copy, and copy it over: \`cp ${LAUNCHER} ${path}\`.`,
          message: `${path} differs from ${LAUNCHER}, which it copies.`,
          subject: path,
        },
      ];
    }

    const copy = String.replace(path, /\/bin\/[^/]+$/u, COPY_NAME);

    if (!BIN_MODULE.test(path) || !String.includes(text, LAUNCHER_IMPORT) || Array.contains(paths, copy)) {
      return [];
    }

    return [
      {
        fix: `Copy it there: \`cp ${LAUNCHER} ${copy}\`.`,
        message: `${path} runs ${LAUNCHER_IMPORT}, but ${copy}, the copy of ${LAUNCHER}, is missing.`,
        subject: copy,
      },
    ];
  };
};

/**
 * Builds the `kit-launchers` Check: each kit's `bin/kit-launcher.mjs` is a copy of kit-foundation's launcher, which a
 * published kit cannot import, and it reports a copy that differs from the launcher and a stand-in that imports the
 * launcher with no copy beside it. A repository without the launcher has nothing to compare.
 */
export const KIT_LAUNCHERS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        const paths = Array.map(context.files, ({ path }) => {
          return path;
        });

        const launcher = Array.findFirst(context.files, ({ path }) => {
          return path === LAUNCHER;
        });

        return Effect.succeed(
          Option.match(launcher, {
            onNone: Function.constant([]),
            onSome: ({ text }) => {
              return Array.flatMap(context.files, fileFindings(text, paths));
            },
          }),
        );
      },
    };
  },
  name: 'kit-launchers',
  options: NoOptionsSchema,
});
