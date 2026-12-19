#!/usr/bin/env node
import { existsSync } from 'node:fs';
import nodeModule from 'node:module';

/**
 * The bundled bin, which the package's build writes into `dist/` after `npm ci` has linked the workspace's executables.
 */
const bundle = new URL('../dist/cli.mjs', import.meta.url);

/**
 * The bin's source, present only in the repository the package is developed in: the published package holds `bin/`
 * and `dist/` alone.
 */
const source = new URL('../src/app/bin.ts', import.meta.url);

/**
 * The export condition under which the manifest maps each of the package's entries to its source, so a configuration
 * that imports the package by its name runs on the same modules as the bin.
 */
const SOURCE_CONDITION = 'microeinhundert-source';

/**
 * The build that writes the bundle.
 */
const BUILD = '`npm run build -w @microeinhundert/workspace-checks`';

/**
 * What the stand-in says where the bundle is not built: the note before it runs the source, and the report where there
 * is no source.
 */
const NOT_BUILT = {
  note: 'dist/cli.mjs is not built',
  report: `workspace-checks is not built, so it cannot run: build it with ${BUILD}.\n`,
};

/**
 * What the stand-in says where the bundle cannot be loaded (a build stopped half-way left it cut off).
 *
 * @param {unknown} cause - Why the bundle did not load, as `import()` rejected.
 */
const unloadable = (cause) => {
  return {
    note: `dist/cli.mjs could not be loaded (${globalThis.String(cause)})`,
    report: `workspace-checks could not load its command line: ${globalThis.String(cause)}\nFix: Run ${BUILD} and run the command again.\n`,
  };
};

/**
 * Writes the report on standard error and ends the process with 2, as every failure that is not Violations does,
 * rather than with Node's 1 for an unhandled rejection, which reads as Violations.
 *
 * @param {string} report - What is wrong and the build to run.
 */
const reportNotRunnable = (report) => {
  globalThis.process.stderr.write(report);
  globalThis.process.exitCode = 2;
};

/**
 * Runs the bin from its source, resolving the package's own entries to their sources too, after saying why on standard
 * error: Node strips the types, which costs a few hundred milliseconds per run against the bundle.
 *
 * @param {string} note - What is wrong with the bundle.
 * @returns {Promise<unknown>} Settles once the source has loaded, or has been reported as unloadable.
 */
const runSource = (note) => {
  globalThis.process.stderr.write(`workspace-checks: ${note}, so it runs from src/ until ${BUILD} builds it.\n`);
  nodeModule.registerHooks({
    resolve: (specifier, context, nextResolve) => {
      return nextResolve(specifier, {
        ...context,
        conditions: [...context.conditions, SOURCE_CONDITION],
      });
    },
  });

  return import(source.href).catch(
    /** @param {unknown} error - Why the source did not load. */
    (error) => {
      reportNotRunnable(`workspace-checks could not load its source either: ${globalThis.String(error)}\nFix: Run ${BUILD} and run the command again.\n`);
    },
  );
};

/**
 * Runs the bin from its source where that is there, and otherwise reports that the bin cannot run.
 *
 * @param {{ readonly note: string; readonly report: string }} problem - What is wrong with the bundle.
 * @returns {Promise<unknown>} Settles once the source has run or the report is written.
 */
const fallBack = (problem) => {
  if (existsSync(source)) {
    return runSource(problem.note);
  }

  reportNotRunnable(problem.report);

  return Promise.resolve();
};

/**
 * The `workspace-checks` command as the package manager links it. The link needs a file that exists when the package
 * is installed, before `dist/` is built, so this committed file stands in for the bundled bin: it loads
 * `dist/cli.mjs`, which reads the same arguments and sets the exit code. Where the bundle is missing or cannot be
 * loaded, it runs the bin from `src/` where that is there, and otherwise says how to build it and exits with 2. It
 * imports only Node builtins, so it runs on whatever Node starts it, and the bin then checks the platform and Node
 * version itself.
 */
if (existsSync(bundle)) {
  try {
    await import(bundle.href);
  } catch (error) {
    await fallBack(unloadable(error));
  }
} else {
  await fallBack(NOT_BUILT);
}
