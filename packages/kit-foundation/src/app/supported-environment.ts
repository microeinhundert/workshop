/**
 * A platform a tool runs on, by the names a message and Node give it.
 */
export interface SupportedPlatform {
  /**
   * The platform's name as a message names it.
   */
  readonly name: string;
  /**
   * The platform's name as Node gives it, as `process.platform` reads.
   */
  readonly platform: string;
}

/**
 * Where a tool runs: its name, the platforms it runs on and the oldest major version of Node; the tool's package
 * manifest names the same in `os` and `engines.node`.
 */
export interface SupportedEnvironment {
  readonly minimumNodeMajor: number;
  readonly platforms: readonly SupportedPlatform[];
  readonly tool: string;
}

/**
 * What the tool needs, as the message names it.
 */
const needed = (environment: SupportedEnvironment) => {
  const platforms = environment.platforms.map((platform) => {
    return platform.name;
  });

  return `${platforms.join(' or ')} and Node.js ${environment.minimumNodeMajor} or newer`;
};

/**
 * Whether the platform is one the tool runs on.
 */
const isSupportedPlatform = (environment: SupportedEnvironment, platform: string) => {
  return environment.platforms.some((supported) => {
    return supported.platform === platform;
  });
};

/**
 * Whether the Node version is one the tool runs on.
 */
const isSupportedNode = (environment: SupportedEnvironment, node: string) => {
  return Number(node.split('.')[0]) >= environment.minimumNodeMajor;
};

/**
 * How to get a Node the tool runs on. A session of an app, such as one that runs a hook, keeps the environment the app
 * opened it with, so another Node reaches the command only once the app has started again. The kit launcher writes the
 * same advice itself (`src/app/kit-launcher.mjs`), since it can import nothing of the foundation.
 */
const nodeAdvice = (environment: SupportedEnvironment) => {
  return `To fix it, quit the app that ran this command and open it again, or start the app or the command from a shell whose \`node -v\` says ${environment.minimumNodeMajor} or newer.`;
};

/**
 * Why the tool cannot run on the given platform and Node version (`process.platform`, `process.versions.node`), as the
 * line its bin answers with, naming what it needs and what it found, and how to get the right Node where only that is
 * wrong; nothing where it runs. How the bin answers (which stream, which exit code) is the tool's to decide.
 *
 * A tool's bin runs this before it loads anything else, on whatever Node starts it, so this module imports nothing, not
 * even Effect, and keeps to syntax and built-ins that old versions of Node have (`vite.config.ts` lints it with the
 * pre-Effect module rules of `@microeinhundert/oxlint-config`).
 */
export const unsupportedEnvironment = (environment: SupportedEnvironment, platform: string, node: string): string | undefined => {
  const problem = `${environment.tool} cannot run here: it needs ${needed(environment)}, and found ${platform} with Node.js ${node}.`;

  if (!isSupportedPlatform(environment, platform)) {
    return `${problem}\n`;
  }

  if (!isSupportedNode(environment, node)) {
    return `${problem} ${nodeAdvice(environment)}\n`;
  }

  return undefined;
};
