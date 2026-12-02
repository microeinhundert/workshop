import { ConfigInvalid } from '#src/features/config/model/config-failures.ts';

/**
 * A configuration file being loaded: its absolute path, and every configuration file of its `extend` chain so far, this
 * one included, which a broken configuration still lets the agent edit.
 */
export interface ConfigFile {
  readonly files: readonly string[];
  readonly path: string;
}

/**
 * The failure for a configuration file that is not a valid configuration, with the given problem.
 */
export const invalidConfig = (file: ConfigFile, problem: string) => {
  return ConfigInvalid.make({
    files: file.files,
    fix: `Correct ${file.path}, then run \`harness-kit config check\` until it passes.`,
    message: `The harness configuration ${file.path} is invalid: ${problem}.`,
  });
};
