/**
 * How the note a hook prints when the bin is not built ({@link missingBinStep}) begins.
 */
export const NOT_BUILT = 'harness-kit is not built';

/**
 * What the steps for a missing bin or runtime name: the project's install command, the folder the settings belong to
 * as the hook entries name it (`$CLAUDE_PROJECT_DIR`), the option of the install that names it, and the Node program
 * the hooks run.
 */
interface MissingBinGuard {
  readonly install: string;
  readonly root: string;
  readonly rootOption: string;
  readonly runtime: string;
}

/**
 * The install that names the folder to install, as a hook entry writes it into a note: the install command, the option
 * that names the folder and the folder as the entry names it (`npm ci --prefix $CLAUDE_PROJECT_DIR`, which the shell
 * that echoes the note expands), so it works from any folder.
 */
const noteInstall = ({ install, root, rootOption }: Omit<MissingBinGuard, 'runtime'>) => {
  return `${install} ${rootOption} ${root}`;
};

/**
 * What a hook does when the Node program it runs (`hookRuntime`) is not there: it prints a note naming the runtime and
 * the install and lets the session go on. Claude Code adds the note to the context at a session start and a prompt.
 */
export const missingRuntimeStep = (guard: MissingBinGuard) => {
  return `{ echo "harness-kit cannot run its hooks: its Node runtime ${guard.runtime} is missing, so install it, then run ${noteInstall(guard)}."; exit 0; }`;
};

/**
 * What a hook does when the bundled bin is not there (a checkout installed without its build, or an install that is
 * running): it prints a note naming the install and lets the session go on, on every event. The kit decides nothing
 * Claude Code cannot do without it: the permission rules and the sandbox `settings sync` wrote hold whether or not the
 * bin runs.
 */
export const missingBinStep = (guard: Omit<MissingBinGuard, 'runtime'>) => {
  return `{ echo "${NOT_BUILT}, so its hooks do not run: install the dependencies with ${noteInstall(guard)}."; exit 0; }`;
};
