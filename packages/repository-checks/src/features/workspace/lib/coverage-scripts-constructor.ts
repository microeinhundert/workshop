import { checkConstructor, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, pipe, Record } from 'effect';

import { flagEndedCoverageScripts, workspaceCoverageScripts } from '#src/features/workspace/lib/coverage-scripts.ts';

/**
 * Builds the `coverage-scripts` Check: every workspace package's `test:coverage` script has the one open form
 * (`HOUSE_COVERAGE=true vp test`), so the arguments after `npm run test:coverage --` read as they would after
 * `vp test`. It reports each package whose script has another form, by its folder.
 */
export const COVERAGE_SCRIPTS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return pipe(
          flagEndedCoverageScripts(workspaceCoverageScripts(context.workspaces)),
          Record.toEntries,
          Array.map(([folder, script]) => {
            return {
              fix: 'Set the script to `HOUSE_COVERAGE=true vp test`, with any other environment assignments before `vp test`, and build its `vite.config.ts` with `packageConfig` (or `HOUSE_COVERAGE`) of `@microeinhundert/oxlint-config/package-config`.',
              message: `The \`test:coverage\` script of ${folder}/package.json is \`${script}\`, which takes the arguments after \`npm run test:coverage --\` as its own instead of passing them to \`vp test\`.`,
              subject: folder,
            };
          }),
          Effect.succeed,
        );
      },
    };
  },
  name: 'coverage-scripts',
  options: NoOptionsSchema,
});
