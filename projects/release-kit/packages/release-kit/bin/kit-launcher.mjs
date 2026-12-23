import { existsSync } from 'node:fs';
import nodeModule from 'node:module';
import { inspect } from 'node:util';

/**
 * The launcher of a kit's command, which each kit's `bin/` holds a byte copy of beside its stand-in
 * (`bin/<kit>.mjs`): the package manager links the stand-in when the package is installed, before `dist/` is built, so
 * the launcher cannot come from a build, and a published install holds no kit-foundation to import it from. The
 * repository's `kit-launchers` Check fails on a copy that differs from this file. It imports only Node builtins, so it
 * runs on whatever Node starts it, and the bin then checks the platform and Node version itself.
 *
 * It loads the bundled bin, `dist/cli.mjs` beside the copy's `bin/`, which reads the arguments and sets the exit code.
 * Where the bundle is missing or cannot be loaded (a build stopped half-way), it runs the bin's source,
 * `src/app/bin.ts`, which only the repository the kit is developed in holds, and otherwise reports that the kit cannot
 * run and the build to run. With `MICROEINHUNDERT_SOURCE=true` it runs the source straight away: the repository's
 * once-per-check commands start so and need no build.
 */

/**
 * The bundled bin, beside the `bin/` that holds the launcher's copy.
 */
const bundle = new URL('../dist/cli.mjs', import.meta.url);

/**
 * The bin's source, present only in the repository the kit is developed in: the published package holds `bin/` and
 * `dist/` alone.
 */
const source = new URL('../src/app/bin.ts', import.meta.url);

/**
 * The export condition under which a kit's manifest maps each of its entries to its source, so a configuration that
 * imports the kit by its name runs on the same modules as the bin.
 */
const SOURCE_CONDITION = 'microeinhundert-source';

/**
 * The variable that asks for the source even where the bundle is built.
 */
const SOURCE_VARIABLE = 'MICROEINHUNDERT_SOURCE';

/**
 * @typedef {object} KitLaunch
 * @property {string} build - The command that builds the kit, as a report names it (in backticks).
 * @property {number} failureExitCode - The code the kit ends with on a failure of its own.
 * @property {string} name - The kit's command, which leads every line the launcher writes.
 */

/**
 * Writes the report on standard error and ends the process with the kit's failure code, rather than with Node's 1 and
 * a stack trace for an unhandled rejection.
 *
 * @param {KitLaunch} kit - The kit.
 * @param {string} report - What is wrong and the build to run.
 */
const reportNotRunnable = (kit, report) => {
  globalThis.process.stderr.write(report);
  globalThis.process.exitCode = kit.failureExitCode;
};

/**
 * What a module that did not load rejected with, for the report: an error's name and message, a text as it is, and any
 * other value as Node shows it, on one line. A module may throw a value without a prototype, for which `String` throws
 * in its turn, and Node's 1 would then take the place of the kit's failure code. It tells what the bin's own report
 * does (`src/app/load-failure.ts` of kit-foundation), which this file cannot import.
 *
 * @param {unknown} cause - What the import rejected with.
 * @returns {string} Its text.
 */
const loadFailureText = (cause) => {
  try {
    if (typeof cause === 'string' || cause instanceof Error) {
      return String(cause);
    }

    return inspect(cause, {
      breakLength: Infinity,
      compact: true,
      customInspect: false,
    });
  } catch {
    return 'a value that cannot be shown';
  }
};

/**
 * Runs the bin from its source, resolving the kit's own entries to their sources too: Node strips the types, which
 * costs a few hundred milliseconds per run against the bundle.
 *
 * @param {KitLaunch} kit - The kit.
 * @returns {Promise<unknown>} Settles once the source has loaded, or has been reported as unloadable.
 */
const runSource = (kit) => {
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
      reportNotRunnable(kit, `${kit.name} could not load its source: ${loadFailureText(error)}\nFix: Run ${kit.build} and run the command again.\n`);
    },
  );
};

/**
 * Runs the bin from its source where that is there, after saying on standard error why the bundle is not used, and
 * otherwise reports that the kit cannot run.
 *
 * @param {KitLaunch} kit - The kit.
 * @param {string} problem - What is wrong with the bundle.
 * @param {string} fix - What clears it where there is no source.
 * @returns {Promise<unknown>} Settles once the source has run or the report is written.
 */
const fallBack = (kit, problem, fix) => {
  if (!existsSync(source)) {
    reportNotRunnable(kit, `${kit.name} cannot run: ${problem}.\nFix: ${fix}\n`);

    return Promise.resolve();
  }

  globalThis.process.stderr.write(`${kit.name}: ${problem}, so it runs from src/ until ${kit.build} builds it.\n`);

  return runSource(kit);
};

/**
 * Starts the kit's command: the source where `MICROEINHUNDERT_SOURCE=true` asks for it, else the bundle, else the
 * source with a note, else a report and the kit's failure code.
 *
 * @param {KitLaunch} kit - The kit.
 * @returns {Promise<unknown>} Settles once the command has loaded, or its failure to is reported.
 */
export const launchKit = (kit) => {
  if (globalThis.process.env[SOURCE_VARIABLE] === 'true') {
    if (existsSync(source)) {
      return runSource(kit);
    }

    reportNotRunnable(kit, `${kit.name} has no src/ to run, which ${SOURCE_VARIABLE}=true asks for: only the repository the kit is developed in holds it.\nFix: Leave ${SOURCE_VARIABLE} unset to run the built kit.\n`);

    return Promise.resolve();
  }

  if (!existsSync(bundle)) {
    return fallBack(kit, 'dist/cli.mjs is not built', `Run ${kit.build} and run the command again.`);
  }

  return import(bundle.href).catch(
    /** @param {unknown} error - Why the bundle did not load. */
    (error) => {
      return fallBack(kit, `dist/cli.mjs could not be loaded (${loadFailureText(error)})`, `A build of ${kit.name} that runs at the same moment can cause this: run the command again in a moment, and if it fails again, run ${kit.build}.`);
    },
  );
};
