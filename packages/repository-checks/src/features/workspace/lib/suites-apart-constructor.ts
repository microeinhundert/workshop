import { configFlag, SUITES_APART } from '@microeinhundert/oxlint-config/suites-apart';
import { checkConstructor, type Finding, NoOptionsSchema, type TextFile } from '@microeinhundert/workspace-checks';
import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, Function, Option, pipe, Predicate, Record, Result, String } from 'effect';

/**
 * The script each kind of suites that runs apart is started with, by the script's name.
 */
const SCRIPTS_APART = Record.fromIterableWith(SUITES_APART, (name) => {
  return [`test:${name}`, `vp test run ${configFlag(name)}`];
});

/**
 * The name of a script that starts test suites of its own
 * choice: every `test:<name>` but the coverage run of the usual suites.
 */
const RUN_APART = /^test:(?!coverage$)/u;

/**
 * Whether a script starts test suites of its own choice with Vitest.
 */
const isRunApart = (command: string, script: string): boolean => {
  return RUN_APART.test(script) && pipe(command, String.includes('vp test'));
};

/**
 * The findings on the scripts of a workspace that start suites apart in another form than the one of their name.
 */
const scriptFindings = ({ folder, manifest }: Workspace): readonly Finding[] => {
  return pipe(
    manifest.scripts ?? {},
    Record.filter(isRunApart),
    Record.toEntries,
    Array.filterMap(([script, command]) => {
      const expected = Record.get(SCRIPTS_APART, script);

      if (Option.contains(expected, command)) {
        return Result.failVoid;
      }

      return Result.succeed({
        fix: Option.match(expected, {
          onNone: Function.constant('Add the kind of suites to `SUITES_APART` of `@microeinhundert/oxlint-config/suites-apart`, or name the script after the one it is.'),
          onSome: (form) => {
            return `Set the script to \`${form}\`, and build that configuration with \`suitesApart\` of \`@microeinhundert/oxlint-config/package-config\`.`;
          },
        }),
        message: `The \`${script}\` script of ${folder}/package.json is \`${command}\`, which is not how suites that run apart are started.`,
        subject: `${folder}: ${script}`,
      });
    }),
  );
};

/**
 * The findings on the suites of a workspace that nothing runs: files
 * named as suites that run apart, which `npm test` leaves out, without the script that starts them.
 */
const unrunFindings = ({ folder, manifest }: Workspace, files: readonly TextFile[]): readonly Finding[] => {
  return Array.filterMap(SUITES_APART, (name) => {
    const script = `test:${name}`;

    const hasSuites = Array.some(files, ({ path }) => {
      return pipe(path, String.startsWith(`${folder}/tests/`)) && pipe(path, String.endsWith(`.${name}.test.ts`));
    });

    if (!hasSuites || Predicate.isNotUndefined(manifest.scripts?.[script])) {
      return Result.failVoid;
    }

    return Result.succeed({
      fix: `Add the script \`${script}\` (\`vp test run ${configFlag(name)}\`) and its configuration.`,
      message: `${folder} holds \`*.${name}.test.ts\` files, which \`npm test\` leaves out, and has no \`${script}\` script that runs them.`,
      subject: `${folder}: ${script}`,
    });
  });
};

/**
 * Builds the `suites-apart` Check: suites that run apart from a package's usual run are started in one way, the script
 * `test:<name>` that names the configuration `<name>.config.ts`, for a name of `SUITES_APART`. It reports each script
 * that starts `vp test` in another form, and each package whose files bear such a name while no script runs them. It
 * cannot see a suite that skips itself by an environment variable.
 */
export const SUITES_APART_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: ({ files, workspaces }) => {
        return Effect.succeed(
          Array.flatMap(workspaces, (workspace) => {
            return [...scriptFindings(workspace), ...unrunFindings(workspace, files)];
          }),
        );
      },
    };
  },
  name: 'suites-apart',
  options: NoOptionsSchema,
});
