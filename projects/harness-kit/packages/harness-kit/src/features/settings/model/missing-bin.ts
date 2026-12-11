import { Function, Option } from 'effect';

/**
 * How the note a hook prints when the bin is not built ({@link missingBinStep}) begins.
 */
export const NOT_BUILT = 'harness-kit is not built';

/**
 * What the step for a missing bin or runtime needs: the project's install command, the folder it installs when not
 * the one the session works in (a plugin's), the folder the settings belong to with the option of the install that
 * names it, and the Node runtime as the hook entries name it.
 */
export interface MissingBinGuard {
  readonly install: string;
  readonly installFolder: Option.Option<string>;
  /**
   * The folder the settings belong to, as the hook entries name it (`$CLAUDE_PROJECT_DIR`).
   */
  readonly root: string;
  readonly rootOption: string;
  readonly runtime: string;
}

/**
 * The install that names the folder to install, as a hook entry writes it into a note (`npm ci --prefix
 * $CLAUDE_PROJECT_DIR`, which the shell that echoes the note expands): the plugin's folder where it has one.
 */
const noteInstall = ({ install, installFolder, root, rootOption }: Omit<MissingBinGuard, 'runtime'>) => {
  return `${install} ${rootOption} ${Option.getOrElse(installFolder, Function.constant(root))}`;
};

/**
 * What a hook does when the Node program it runs (`hookRuntime`) is not there: it prints a note naming the runtime and
 * the install, and lets the session go on.
 */
export const missingRuntimeStep = (guard: MissingBinGuard) => {
  return `{ echo "harness-kit cannot run its hooks: its Node runtime ${guard.runtime} is missing, so install it, then run ${noteInstall(guard)}."; exit 0; }`;
};

/**
 * What a hook does when the bundled bin is not there (a checkout installed without its build): it prints a note naming
 * the install, which Claude Code adds to the context at a session start and a prompt, and lets the session go on.
 */
export const missingBinStep = (guard: MissingBinGuard) => {
  return `{ echo "${NOT_BUILT}, so its hooks do not run: install the dependencies with ${noteInstall(guard)}."; exit 0; }`;
};
