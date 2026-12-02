/**
 * The platforms the kit runs on, as Node names them (`process.platform`); the package manifest's `os` lists the same.
 */
export const SUPPORTED_PLATFORMS: readonly string[] = ['darwin', 'linux'];

/**
 * The oldest major version of Node the kit runs on; the package manifest's `engines.node` names the same.
 */
export const MINIMUM_NODE_MAJOR = 26;

/**
 * What the kit needs, as the message names it.
 */
const NEEDED = `macOS or Linux and Node.js ${MINIMUM_NODE_MAJOR} or newer`;

/**
 * How the bin answers in an environment the kit does not run in: the message, the stream it goes to and the exit code.
 */
export interface EnvironmentRefusal {
  readonly code: 0 | 2;
  readonly stream: 'stderr' | 'stdout';
  readonly text: string;
}

/**
 * Whether the platform and Node version are ones the kit runs on.
 */
const isSupported = (platform: string, node: string) => {
  return SUPPORTED_PLATFORMS.includes(platform) && Number(node.split('.')[0]) >= MINIMUM_NODE_MAJOR;
};

/**
 * How a call answers the message: a session start shows it as a notice on standard output, a stop keeps it on standard
 * error and lets the agent stop, and every other hook call and command fails with exit 2, the message on standard error.
 */
const refusalOf = (args: readonly string[], text: string): EnvironmentRefusal => {
  const at = args.indexOf('hook');
  const event = at === -1 ? undefined : args[at + 1];

  if (event === 'SessionStart') {
    return {
      code: 0,
      stream: 'stdout',
      text,
    };
  }

  if (event === 'Stop' || event === 'SubagentStop') {
    return {
      code: 0,
      stream: 'stderr',
      text,
    };
  }

  return {
    code: 2,
    stream: 'stderr',
    text,
  };
};

/**
 * How the bin answers the given arguments on the given platform and Node version (`process.platform`,
 * `process.versions.node`) when the kit does not run there, naming what it needs and what it found; nothing when it
 * does. A hook call blocks, but for a session start and a stop, which never do (`refusalOf`); every command fails
 * before it does any work.
 *
 * The bin runs this before it loads anything else, on whatever Node starts it, so this module imports nothing, not even
 * Effect, and keeps to syntax and built-ins that old versions of Node have (`vite.config.ts` lints it with the
 * pre-Effect module rules of `@microeinhundert/oxlint-config`, which turn off the rules that ask for Effect).
 */
export const environmentRefusal = (args: readonly string[], platform: string, node: string): EnvironmentRefusal | undefined => {
  if (isSupported(platform, node)) {
    return undefined;
  }

  return refusalOf(args, `harness-kit cannot run here: it needs ${NEEDED}, and found ${platform} with Node.js ${node}.\n`);
};
