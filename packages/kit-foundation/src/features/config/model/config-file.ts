import { thrownError } from '@microeinhundert/effect-kit';
import { Array, Option, pipe, Predicate, String } from 'effect';

import { ConfigInvalid, ConfigLoosened, ConfigUnloadable } from '#src/features/config/model/config-failures.ts';
import type { KitTool } from '#src/features/config/model/kit-tool.ts';

/**
 * A configuration file being loaded: its absolute path, and every configuration file of its `extend` chain so far, this
 * one included, which a broken configuration still lets the agent edit.
 */
export interface ConfigFile {
  readonly files: readonly string[];
  readonly path: string;
}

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
 * An import of the configuration that Node refused because the module it names does not export the name: the module
 * as the import wrote it and the missing name.
 */
interface MissingExport {
  readonly module: string;
  readonly name: string;
}

/**
 * The message of Node's refusal of an import whose module lacks the imported name.
 */
const MISSING_EXPORT = /^The requested module '(?<module>[^']+)' does not provide an export named '(?<name>[^']+)'$/u;

/**
 * The import a load failure refused for a missing export, where `cause` is Node's `SyntaxError` for one; none for any
 * other failure.
 */
export const missingExport = (cause: unknown): Option.Option<MissingExport> => {
  return pipe(
    thrownError(cause),
    Option.filter(({ name }) => {
      return name === 'SyntaxError';
    }),
    Option.flatMap(({ message }) => {
      return String.match(message, MISSING_EXPORT);
    }),
    Option.flatMapNullishOr((match) => {
      return match.groups;
    }),
    Option.flatMap((groups) => {
      return Option.all({
        module: Option.fromNullishOr(groups.module),
        name: Option.fromNullishOr(groups.name),
      });
    }),
  );
};

/**
 * The texts of the failures a swapped bundle causes: V8's report of reading `bind` of an `undefined` export, which only
 * a chunk that lacks what its importer expects leaves (a bug in a configuration reads other properties, or a `null`),
 * and Effect's `Fiber.runLoop: Not a valid effect`.
 */
const SWAPPED_BUNDLE_MARKS = ["Cannot read properties of undefined (reading 'bind')", 'Fiber.runLoop: Not a valid effect'];

/**
 * The text of a load failure: an `Error`'s message, or the string itself, which is how Effect's runtime rejects an
 * import that ends in its `runLoop` defect; none for any other value.
 */
const failureText = (cause: unknown): Option.Option<string> => {
  return pipe(
    thrownError(cause),
    Option.map(({ message }) => {
      return message;
    }),
    Option.orElse(() => {
      return Option.liftPredicate(cause, Predicate.isString);
    }),
  );
};

/**
 * Whether a load failure has the form of a bundle swapped under the running load: a module of one build calls into
 * another build's chunk that lacks what it expects, which Node reports as a `TypeError` reading `bind` of nothing or
 * as Effect's `Fiber.runLoop: Not a valid effect`, which reaches the import as an `Error` or as a bare string.
 */
export const swappedBundle = (cause: unknown): boolean => {
  return Option.exists(failureText(cause), (text) => {
    return Array.some(SWAPPED_BUNDLE_MARKS, (mark) => {
      return String.includes(text, mark);
    });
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
