import { Array, String } from 'effect';

import { ConfigInvalid, ConfigLoosened, ConfigUnloadable } from '#src/features/config/model/config-failures.ts';
import type { ConfigFile } from '#src/features/config/model/config-file.ts';
import type { MissingExport } from '#src/features/config/model/failed-import.ts';
import type { KitTool } from '#src/features/config/model/kit-tool.ts';

/**
 * The failure for a configuration file that is not a valid configuration of the tool, with the given problem.
 */
export const invalidConfig = (tool: KitTool, file: ConfigFile, problem: string) => {
  return ConfigInvalid.make({
    files: file.files,
    fix: `Correct ${file.path}, then run \`${tool.checkCommand}\` until it passes.`,
    message: `The ${tool.configNoun} ${file.path} is invalid: ${problem}.`,
  });
};

/**
 * The failure for a configuration file that could not be loaded, with the given problem.
 */
export const unloadableConfig = (tool: KitTool, file: ConfigFile, problem: string) => {
  return ConfigUnloadable.make({
    files: file.files,
    fix: `Make ${file.path} load (a JSON file holds one JSON object; a TypeScript file default-exports \`defineConfig({ … })\` and imports only what resolves from its folder), then run \`${tool.checkCommand}\` until it passes.`,
    message: `The ${tool.configNoun} ${file.path} could not be loaded: ${problem}.`,
  });
};

/**
 * The same failure of a load, holding what the load threw, whose stack and own cause the message leaves out.
 */
export const unloadableBy = (cause: unknown, { files, fix, message }: ConfigUnloadable) => {
  return ConfigUnloadable.make({
    cause,
    files,
    fix,
    message,
  });
};

/**
 * The same failure of a TypeScript file that Node read as CommonJS,
 * since the given `package.json` says so: its fix changes that type.
 */
export const commonJsConfig = (tool: KitTool, manifest: string, { cause, files, message }: ConfigUnloadable) => {
  return ConfigUnloadable.make({
    cause,
    files,
    fix: `Set \`"type": "module"\` in ${manifest} (\`npm pkg set type=module\` in its folder), whose \`"type": "commonjs"\` keeps Node.js from loading a TypeScript file with an \`import\` or an \`export\`, then run \`${tool.checkCommand}\` until it passes.`,
    message,
  });
};

/**
 * The failure for a configuration file whose import names an export its module lacks. A relative module is a chunk of
 * a bundle the configuration loads, which lacks the name only while a build rewrites the bundle, so a retry passes; a
 * package lacks it when its installed build is older than the configuration, which a rebuild or an update fixes.
 */
export const outdatedImportConfig = (tool: KitTool, file: ConfigFile, refused: MissingExport) => {
  if (String.startsWith(refused.module, '.')) {
    return ConfigUnloadable.make({
      files: file.files,
      fix: `Retry in a moment, once the build that rewrites the bundle has finished; if it fails again, rebuild the package whose bundle it is and run \`${tool.checkCommand}\` until it passes.`,
      message: `The ${tool.configNoun} ${file.path} could not be loaded: \`${refused.module}\` does not export \`${refused.name}\`, as when a bundle it loads holds the chunks of two builds while a build rewrites it.`,
    });
  }

  return ConfigUnloadable.make({
    files: file.files,
    fix: `Rebuild ${refused.module} where it is built from source in this repository (\`npm run build -w ${refused.module}\`; retry in a moment if a build of it runs now), or update it to the version the configuration was written for, then run \`${tool.checkCommand}\` until it passes.`,
    message: `The ${tool.configNoun} ${file.path} could not be loaded: it imports \`${refused.name}\` from \`${refused.module}\`, which the installed build of ${refused.module} does not export, so that build is older than the configuration.`,
  });
};

/**
 * The failure for a configuration file that loosens the configuration it extends, listing each loosening.
 */
export const loosenedConfig = (tool: KitTool, file: ConfigFile, loosenings: readonly string[]) => {
  return ConfigLoosened.make({
    files: file.files,
    fix: `Remove those changes from ${file.path}: a configuration that extends another one may only ${tool.tightenings}. Loosen a ${tool.entryNoun} in the extended configuration itself.`,
    message: `The ${tool.configNoun} ${file.path} loosens the configuration it extends: ${Array.join(loosenings, '; ')}.`,
  });
};

/**
 * The failure for a configuration file whose load failed in the form of a bundle swapped while it loaded.
 */
export const swappedBundleConfig = (tool: KitTool, file: ConfigFile, problem: string) => {
  return ConfigUnloadable.make({
    files: file.files,
    fix: `Retry in a moment, once the build that rewrites the bundle has finished; if it fails again, rebuild the package whose bundle it is and run \`${tool.checkCommand}\` until it passes.`,
    message: `The ${tool.configNoun} ${file.path} could not be loaded: ${problem}, as when a bundle it loads holds the chunks of two builds while a build rewrites it.`,
  });
};
