import { checkConstructor, type CheckContext, type Finding, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { DEPENDENCY_FIELDS, type PackageManifest } from '@microeinhundert/workspaces';
import { Array, Effect, Option, Record, Result, String } from 'effect';

import { type ReactDiagnostic, reactReports, type WorkspaceReport } from '#src/features/workspace/lib/react-doctor.ts';

/**
 * The modules React Doctor reads.
 */
const MODULE = /\.[jt]sx?$/u;

/**
 * The modules that hold JSX.
 */
const JSX_MODULE = /\.[jt]sx$/u;

/**
 * How to fix a run whose answer is not whole.
 */
const UNANSWERED_FIX = 'Install the workspace (`npm ci` at the repository root), then make `npm run react-doctor -- --project <folder>` run without a warning.';

/**
 * Whether a manifest names React among its dependencies of any kind.
 */
const dependsOnReact = (manifest: PackageManifest) => {
  return Array.some(DEPENDENCY_FIELDS, (field) => {
    return Option.exists(Option.fromUndefinedOr(manifest[field]), Record.has('react'));
  });
};

/**
 * The paths of a folder's modules, given from the folder.
 */
const modulesIn = (paths: readonly string[], folder: string) => {
  const start = `${folder}/`;

  const inside = Array.filter(paths, (path) => {
    return String.startsWith(path, start) && MODULE.test(path);
  });

  return Array.map(inside, String.slice(start.length));
};

/**
 * The workspaces with React code: those that depend on React, and those that hold a module with JSX.
 */
const reactWorkspaces = ({ trackedPaths, untrackedPaths, workspaces }: CheckContext) => {
  const paths = Array.appendAll(trackedPaths, untrackedPaths);

  return Array.filterMap(workspaces, ({ folder, manifest }) => {
    const modules = modulesIn(paths, folder);

    const holdsJsx = Array.some(modules, (path) => {
      return JSX_MODULE.test(path);
    });

    if (!holdsJsx && !dependsOnReact(manifest)) {
      return Result.failVoid;
    }

    return Result.succeed({
      folder,
      modules,
    });
  });
};

/**
 * The finding of what React Doctor found at one place of a workspace. Its subject holds no line, which moves with
 * every edit above it.
 */
const diagnosticFinding = (folder: string, { filePath, help, line, message, plugin, rule }: ReactDiagnostic): Finding => {
  const file = `${folder}/${filePath}`;
  const place = line > 0 ? `${file}:${line}` : file;

  return {
    fix: String.isNonEmpty(help) ? help : `See \`npm run react-doctor -- rules explain ${plugin}/${rule}\`.`,
    message: `${place}: ${message} (${plugin}/${rule})`,
    subject: `${file}: ${plugin}/${rule}`,
  };
};

/**
 * The findings of one workspace: what React Doctor found, and what it left out.
 */
const reportFindings = ({ diagnostics, folder, gaps }: WorkspaceReport): readonly Finding[] => {
  const found = Array.map(diagnostics, (diagnostic) => {
    return diagnosticFinding(folder, diagnostic);
  });

  const missing = Array.map(gaps, (gap): Finding => {
    return {
      fix: UNANSWERED_FIX,
      message: `React Doctor did not check all of ${folder}: ${gap}.`,
      subject: folder,
    };
  });

  return [...found, ...missing];
};

/**
 * Builds the `react-doctor` Check: React Doctor finds nothing, of any severity, in any workspace with React code, by
 * the rules of the root's `doctor.config.ts` and the workspace's own. It gives React Doctor the workspaces by their
 * folders, since React Doctor finds none below a glob with two stars by itself, and reports what React Doctor passes
 * over without a word: a configuration that
 * does not load or turns a whole pass off, a rule in it that does not exist, a pass, a module or a workspace it left
 * out.
 */
export const REACT_DOCTOR_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: Effect.fnUntraced(function* (context) {
        const workspaces = reactWorkspaces(context);

        if (Array.isReadonlyArrayEmpty(workspaces)) {
          return [];
        }

        return yield* reactReports(context.root, workspaces).pipe(
          Effect.map(Array.flatMap(reportFindings)),
          Effect.catchTag('ReactDoctorUnanswered', ({ message }) => {
            return Effect.succeed([
              {
                fix: UNANSWERED_FIX,
                message,
                subject: 'react-doctor',
              },
            ]);
          }),
        );
      }),
    };
  },
  name: 'react-doctor',
  options: NoOptionsSchema,
});
