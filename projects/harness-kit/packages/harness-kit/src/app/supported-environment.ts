import { type SupportedEnvironment, unsupportedEnvironment } from '@microeinhundert/kit-foundation/supported-environment';

/**
 * The oldest major version of Node the kit runs on; the package manifest's `engines.node` names the same.
 */
export const MINIMUM_NODE_MAJOR = 26;

/**
 * Where the kit runs: macOS and Linux, on Node {@link MINIMUM_NODE_MAJOR} or newer; the package manifest's `os` and
 * `engines.node` name the same.
 */
export const SUPPORTED_ENVIRONMENT: SupportedEnvironment = {
  minimumNodeMajor: MINIMUM_NODE_MAJOR,
  platforms: [
    { name: 'macOS', platform: 'darwin' },
    { name: 'Linux', platform: 'linux' },
  ],
  tool: 'harness-kit',
};

/**
 * The platforms the kit runs on, as Node names them (`process.platform`); the package manifest's `os` lists the same.
 */
export const SUPPORTED_PLATFORMS: readonly string[] = SUPPORTED_ENVIRONMENT.platforms.map((supported) => {
  return supported.platform;
});

/**
 * How the bin answers in an environment the kit does not run in: the message, the stream it goes to and the exit code.
 */
interface EnvironmentRefusal {
  readonly code: 0 | 1 | 2;
  readonly stream: 'stderr' | 'stdout';
  readonly text: string;
}

/**
 * How a call answers the message: a session start shows it as a notice on standard output; every other hook call exits
 * 1 with it on standard error, which Claude Code reports as a broken hook and goes on past, so no call and no stop is
 * blocked on it; and every command fails with exit 2, the message on standard error.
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

  if (event !== undefined) {
    return {
      code: 1,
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
 * does. A hook call never blocks on it (`refusalOf`); every command fails before it does any work.
 *
 * The bin runs this before it loads anything else, on whatever Node starts it, so this module imports nothing but the
 * foundation's check (`@microeinhundert/kit-foundation/supported-environment`), which imports nothing itself, not even
 * Effect, and keeps to syntax and built-ins that old versions of Node have (`vite.config.ts` lints it with the
 * pre-Effect module rules of `@microeinhundert/oxlint-config`, which turn off the rules that ask for Effect).
 */
export const environmentRefusal = (args: readonly string[], platform: string, node: string): EnvironmentRefusal | undefined => {
  const text = unsupportedEnvironment(SUPPORTED_ENVIRONMENT, platform, node);

  if (text === undefined) {
    return undefined;
  }

  return refusalOf(args, text);
};
