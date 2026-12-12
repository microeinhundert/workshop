import { checkConstructor, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, Function, pipe, Result } from 'effect';

import { strayExportTargets } from '#src/features/workspace/lib/export-targets.ts';

/**
 * Builds the `export-targets` Check: every TypeScript target of a package's `exports` is an entry (a barrel in
 * `src/app/`, `tests/helpers/testing.ts`, a root `*.config.ts` or a module in `tooling/`), never a module of a
 * feature or of `shared/`. It reports each package whose map points at one, by its folder, with those targets.
 */
export const EXPORT_TARGETS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return pipe(
          Array.filterMap(context.workspaces, ({ folder, manifest }) => {
            const stray = strayExportTargets(manifest.exports);

            return Array.match(stray, {
              onEmpty: Function.constant(Result.failVoid),
              onNonEmpty: (found) => {
                const paths = Array.map(found, (path) => {
                  return `\`${path}\``;
                });

                return Result.succeed({
                  fix: 'Point the entry at a barrel in `src/app/` that re-exports what it offers; `tests/helpers/testing.ts`, a root `*.config.ts` and a module in `tooling/` are the other targets.',
                  message: `The \`exports\` of ${folder}/package.json point at source files outside an entry: ${Array.join(paths, ', ')}.`,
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
  name: 'export-targets',
  options: NoOptionsSchema,
});
