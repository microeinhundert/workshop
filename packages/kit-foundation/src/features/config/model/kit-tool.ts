/**
 * The two files a tool's configuration may be, as absolute paths in the folder searched: its TypeScript module and its
 * JSON file.
 */
export interface ConfigCandidates {
  readonly json: string;
  readonly typescript: string;
}

/**
 * The tool the foundation works for, as its messages name it.
 */
export interface KitTool {
  /**
   * The command that checks the configuration, which a fix asks to run until it passes.
   */
  readonly checkCommand: string;
  /**
   * The configuration's file name without its ending, `<configName>.ts` or `<configName>.json`.
   */
  readonly configName: string;
  /**
   * What a message calls the configuration (`the <configNoun> <path> is invalid`).
   */
  readonly configNoun: string;
  /**
   * What an entry's `use` names (`not a <constructorNoun> of <name>`).
   */
  readonly constructorNoun: string;
  /**
   * What one entry of the configuration configures, for a loosening's fix (`Loosen a <entryNoun> in the extended
   * configuration itself`).
   */
  readonly entryNoun: string;
  /**
   * The fix when the searched folder holds no configuration, from the two files it may create there.
   */
  readonly missingConfigFix: (candidates: ConfigCandidates) => string;
  /**
   * The command a person runs (`<name> config check`), which a message names as the one that searched or cannot tell.
   */
  readonly name: string;
  /**
   * What a configuration that extends another one may change, for the fix of a loosening (`may only <tightenings>`).
   */
  readonly tightenings: string;
}

/**
 * The names a tool's configuration has in a folder, in the order they are looked for: the TypeScript module, then the
 * JSON file.
 */
export const configFileNames = (tool: KitTool): readonly [string, string] => {
  return [`${tool.configName}.ts`, `${tool.configName}.json`];
};
