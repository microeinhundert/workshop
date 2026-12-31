import { globSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * What the root and every workspace declare in their `package.json`, as far as a run of their scripts needs it.
 */
interface Manifest {
  readonly name: string;
  readonly scripts?: { readonly [script: string]: string };
  readonly workspaces?: readonly string[];
}

/**
 * A script of the root or of a workspace: whose it is, the folder of its package, and its name.
 */
interface OwnedScript {
  readonly folder: string;
  readonly manifest: Manifest;
  readonly script: string;
}

/**
 * The test files that need the shell and the tools of the system itself. To record what a cached script reads, `vp run`
 * gives it others on a Mac, which know less (`set -m`), in place of those macOS protects.
 */
const SYSTEM_SHELL_SUITES = 'tests/**/*.system-shell.test.ts';

/**
 * What leaves {@link SYSTEM_SHELL_SUITES} out of a test run: their files, and their
 * project where a package has projects, which Vitest's `--exclude` does not reach.
 */
const WITHOUT_SYSTEM_SHELL = `--exclude '${SYSTEM_SHELL_SUITES}' --project '!system-shell'`;

/**
 * The manifest in a folder.
 */
const manifestIn = (folder: string): Manifest => JSON.parse(readFileSync(`${folder}/package.json`, 'utf8'));

/**
 * Each of the scripts, of every workspace that has it, or else of the root. A script
 * nobody has stops the run, since a check that is gone would otherwise pass.
 */
const ownedScripts = (root: string, scripts: readonly string[]): readonly OwnedScript[] => {
  const own = { folder: root, manifest: manifestIn(root) };
  const manifests = globSync(
    (own.manifest.workspaces ?? []).map((folders) => `${folders}/package.json`),
    { cwd: root },
  );
  const workspaces = manifests.map((path) => `${root}/${dirname(path)}`).map((folder) => ({ folder, manifest: manifestIn(folder) }));

  return scripts.flatMap((script) => {
    const having = (owners: readonly Omit<OwnedScript, 'script'>[]) => owners.filter(({ manifest }) => manifest.scripts?.[script] !== undefined);
    const inWorkspaces = having(workspaces);
    const owners = inWorkspaces.length > 0 ? inWorkspaces : having([own]);

    if (owners.length === 0) {
      throw new Error(`EVERY names the script \`${script}\`, which neither a workspace nor the root has.`);
    }

    return owners.map((owner) => ({ ...owner, script }));
  });
};

/**
 * The commands of a script which `vp run` cannot run whole from its cache, each by the name of its task; none for any
 * other script. The root's `workspace:check` reads what git tracks, which is no file it opens, so it always runs. On a
 * Mac the tests that need the system's shell always run too, apart from the rest of their package's.
 */
const ownCommands = ({ folder, manifest, script }: OwnedScript): { readonly [task: string]: string } => {
  const specifier = `${manifest.name}#${script}`;
  const task = `every:${manifest.name}:${script}`;

  if (script === 'workspace:check') {
    return { [task]: `vp run --no-cache ${specifier}` };
  }

  if (script === 'test' && process.platform === 'darwin' && globSync(SYSTEM_SHELL_SUITES, { cwd: folder }).length > 0) {
    return {
      [`${task}:system-shell`]: `vp run --no-cache ${specifier} .system-shell.test.ts`,
      [task]: `vp run ${specifier} ${WITHOUT_SYSTEM_SHELL}`,
    };
  }

  return {};
};

/**
 * The task `every`, which runs the scripts the variable `EVERY` names, of every workspace at once, where `vp run` takes
 * one (`EVERY='lint typecheck' vp run every`), and a task for each command it needs in place of a plain run. Where
 * `EVERY` names none, it says so and fails, since a run that checked nothing would otherwise pass.
 *
 * A cached task is not given the variable, so none reads the manifests, which would each count as an input of it.
 */
export const everyTasks = (root: string) => {
  const scripts = (process.env.EVERY ?? '').split(' ').filter((name) => name !== '');

  if (scripts.length === 0) {
    return {
      every: {
        cache: false,
        command: `node --input-type=module -e "console.error('Name the scripts to run: EVERY=\\'lint test\\' npx vp run every'); process.exit(1);"`,
      },
    };
  }

  const owned = ownedScripts(root, scripts).map((script) => ({ commands: ownCommands(script), specifier: `${script.manifest.name}#${script.script}` }));
  const commands = owned.flatMap((script) => Object.entries(script.commands));

  return {
    every: {
      cache: false,
      command: [],
      dependsOn: owned.flatMap((script) => (Object.keys(script.commands).length > 0 ? Object.keys(script.commands) : [script.specifier])),
    },
    ...Object.fromEntries(commands.map(([task, command]) => [task, { command }])),
  };
};
