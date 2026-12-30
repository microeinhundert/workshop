import { globSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite-plus';

/**
 * The lint configuration of the root, which has no rules: a lint run from here would lint a package's files without the
 * package's rules and pass them, so it stops and names the command that lints them from the package. Only a process that
 * may run Oxlint loads the check, which brings Effect, so `vp fmt` reads this file as fast as before.
 *
 * It is a field that has to be computed for the check to run at all: Vite+ reads the fields it can from the text of this
 * file, and where the text has no `lint` it lets Oxlint run without a configuration and never evaluates the file.
 */
const rootLint = async () => {
  if (process.argv[1]?.includes('oxlint')) {
    const { refuseRootLint } = await import('@microeinhundert/oxlint-config/check-wrapper');

    refuseRootLint();
  }

  return {};
};

/**
 * The repository root, the folder of this configuration.
 */
const ROOT = dirname(fileURLToPath(import.meta.url));

// A format run from the root that names no path would rewrite every file of the workspace, the files other agents are
// editing included, so it stops and names the command that formats given files. A package's own `fmt` script runs in
// the package folder and passes. The check loads only for such a run.
if (process.argv[1]?.includes('oxfmt') && process.cwd() === ROOT && process.argv.slice(2).every((argument) => argument.startsWith('-'))) {
  const { refuseRootFormat } = await import('@microeinhundert/oxlint-config/check-wrapper');

  refuseRootFormat(ROOT);
}

/**
 * The skills installed from skills.sh, as `skills-lock.json` pins them.
 */
const LOCKED_SKILLS: { readonly [key: string]: unknown } = JSON.parse(readFileSync(new URL('./skills-lock.json', import.meta.url), 'utf8')).skills;

/**
 * Skills installed from skills.sh; `skills-lock.json` pins their content, so they stay byte for byte as
 * installed (`.agents/VENDORED.md`). They come from the lock file, so installing one needs no edit here.
 */
const VENDORED_AGENT_FILES = Object.keys(LOCKED_SKILLS).map((skill) => `.agents/skills/${skill}/**`);

/**
 * Build output, generated typings, local state, license notices kept as their authors wrote them, and the files a tool
 * writes in its own layout: the lockfile, and the baseline the checks' `baseline sync` writes one list item per
 * line, where the formatter would collapse a short list and fail the check of a file the tool just wrote.
 */
const GENERATED_FILES = ['**/*.module.css.d.ts', '**/dist/**', '.claude/**', '.codegraph/**', '**/LICENSE', '**/generated-specs/**', 'package-lock.json', 'workspace-checks.baseline.json'];

/**
 * What the root and every workspace declare in their `package.json`, as far as a run of their scripts needs it.
 */
interface Manifest {
  readonly name: string;
  readonly scripts?: { readonly [script: string]: string };
  /**
   * Whether the package's tests need the shell and the tools of the system itself. To record what a cached script
   * reads, `vp run` gives it others on a Mac, which know less (`set -m`), in place of those macOS protects.
   */
  readonly systemShell?: boolean;
  readonly workspaces?: readonly string[];
}

/**
 * The manifest of the root or of a workspace, by its path from the root.
 */
const manifestAt = (path: string): Manifest => JSON.parse(readFileSync(`${ROOT}/${path}`, 'utf8'));

/**
 * The scripts `EVERY` names, which a run of the task `every` runs. A cached task is not given the variable, so none of
 * them reads the manifests below, which would each count as an input of it.
 */
const EVERY = (process.env.EVERY ?? '').split(' ').filter((name) => name !== '');

/**
 * Whether no run may answer a script from its cache: the root's `workspace:check` reads what git tracks, which is no
 * file it opens, and the tests that need the system's own shell are not run as a cached script on a Mac.
 */
const isNeverCached = ({ systemShell = false }: Manifest, script: string) => script === 'workspace:check' || (systemShell && script === 'test' && process.platform === 'darwin');

/**
 * Each script {@link EVERY} names, of every workspace that has it, or else of the root. A script
 * nobody has stops the run, since a check that is gone would otherwise pass.
 */
const everyScript = () => {
  if (EVERY.length === 0) {
    return [];
  }

  const root = manifestAt('package.json');
  const workspaces = globSync(
    (root.workspaces ?? []).map((folders) => `${folders}/package.json`),
    { cwd: ROOT },
  ).map(manifestAt);

  return EVERY.flatMap((script) => {
    const inWorkspaces = workspaces.filter(({ scripts }) => scripts?.[script] !== undefined);
    const owners = inWorkspaces.length > 0 ? inWorkspaces : [root].filter(({ scripts }) => scripts?.[script] !== undefined);

    if (owners.length === 0) {
      throw new Error(`EVERY names the script \`${script}\`, which neither a workspace nor the root has.`);
    }

    return owners.map((owner) => ({ isCached: !isNeverCached(owner, script), specifier: `${owner.name}#${script}` }));
  });
};

/**
 * What a run of the task `every` waits for.
 */
const EVERY_SCRIPT = everyScript();

/**
 * The name of the root's task that runs a script uncached, which the script's own name may not be.
 */
const uncachedTask = (specifier: string) => `uncached:${specifier.replace('#', ':')}`;

/**
 * What the task `every` runs itself: nothing beside the scripts it waits for, but where `EVERY` names
 * none, a command that says so and fails, since a run that checked nothing would otherwise pass.
 */
const EVERY_COMMAND = EVERY.length > 0 ? [] : `node --input-type=module -e "console.error('Name the scripts to run: EVERY=\\'lint test\\' npx vp run every'); process.exit(1);"`;

/**
 * The one format configuration of the workspace. `vp fmt` discovers it from any directory, so a package's `fmt` and
 * `fmt:check` tasks and a run from the repository root format a file the same way.
 */
export default defineConfig({
  fmt: {
    ignorePatterns: [...GENERATED_FILES, ...VENDORED_AGENT_FILES],
    // A `.jsonc` file is an example of a protocol message, which the kit reads as JSON: comments are taken out, but a
    // trailing comma would not parse.
    overrides: [
      {
        files: ['*.jsonc'],
        options: {
          trailingComma: 'none',
        },
      },
    ],
    printWidth: 260,
    singleQuote: true,
    sortImports: true,
    sortPackageJson: {
      sortScripts: true,
    },
  },
  lint: await rootLint(),
  // How `vp run` runs the scripts of every workspace: it records what each reads, answers an unchanged one from its
  // cache, and needs no list of inputs. A script stays in its `package.json`; what it reads of the environment, its
  // program asks of the runner (`taskVariables` of the effect-kit, `HOUSE_WORKERS` of the lint configuration).
  run: {
    cache: {
      scripts: true,
    },
    tasks: {
      // `EVERY='lint typecheck' vp run every` runs several scripts of every workspace at once, where `vp run` takes one.
      every: {
        cache: false,
        command: EVERY_COMMAND,
        dependsOn: EVERY_SCRIPT.map(({ isCached, specifier }) => (isCached ? specifier : uncachedTask(specifier))),
      },
      ...Object.fromEntries(EVERY_SCRIPT.filter(({ isCached }) => !isCached).map(({ specifier }) => [uncachedTask(specifier), { cache: false, command: `vp run --no-cache ${specifier}` }])),
    },
  },
});
