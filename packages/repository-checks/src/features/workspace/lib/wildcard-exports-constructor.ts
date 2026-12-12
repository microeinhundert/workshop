import { checkConstructor, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, Function, pipe, Result } from 'effect';

import { wildcardExports } from '#src/features/workspace/lib/wildcard-exports.ts';

/**
 * Builds the `wildcard-exports` Check: a package's `exports` map one barrel at `.`, with named entries beside it, and
 * never map its files out by a wildcard. It reports each package whose map holds a `*`, by its folder, with the
 * subpaths and targets that hold one.
 */
export const WILDCARD_EXPORTS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return pipe(
          Array.filterMap(context.workspaces, ({ folder, manifest }) => {
            const wildcards = wildcardExports(manifest.exports);

            return Array.match(wildcards, {
              onEmpty: Function.constant(Result.failVoid),
              onNonEmpty: (found) => {
                const paths = Array.map(found, (path) => {
                  return `\`${path}\``;
                });

                return Result.succeed({
                  fix: 'Export one barrel at `.`, and a named entry beside it only for a reason its README states (bundle size, server and client, a module a tool loads by path); import from those entries.',
                  message: `The \`exports\` of ${folder}/package.json export files by a wildcard: ${Array.join(paths, ', ')}.`,
                  subject: folder,
                });
              },
            });
          }),
          Effect.succeed,
        );
      },
    };
  },
  name: 'wildcard-exports',
  options: NoOptionsSchema,
});
