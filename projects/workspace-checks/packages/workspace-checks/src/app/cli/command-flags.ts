// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { configFlag, rootFlag } from '@microeinhundert/kit-foundation';
import { Array, Option } from 'effect';
import { Flag } from 'effect/cli';

import { WORKSPACE_CHECKS_TOOL } from '#src/features/config/model/workspace-checks-tool.ts';

/**
 * `--config <path>`: the configuration every command uses, instead of `workspace-checks.config.ts` or
 * `workspace-checks.config.json` at the repository root.
 */
export const ConfigFlag = configFlag(WORKSPACE_CHECKS_TOOL);

/**
 * `--root <folder>`: the repository to check, instead of the one of the working directory.
 */
export const RootFlag = rootFlag('The repository root whose configuration to use and whose files to check, instead of the nearest folder whose package.json declares workspaces at or above the working directory');

/**
 * `--check <id>`, repeatable: the entries whose Checks to run, comparing only their part of the baseline.
 */
export const ChecksFlag = Flag.String('check').pipe(
  Flag.atLeast(0),
  Flag.map((ids) => {
    return Option.liftPredicate(ids, Array.isReadonlyArrayNonEmpty);
  }),
  Flag.withDescription('The id of an entry whose Check to run, comparing only its part of the baseline; repeat it for more, every entry when absent'),
);

/**
 * `--json`: print one JSON value on standard output instead of text. A failing run still writes its one-line summary
 * to standard error, as every failure's message goes there, so the description names both streams.
 */
export const JsonFlag = Flag.Boolean('json').pipe(Flag.withDefault(false), Flag.withDescription('Print the result as one JSON value on standard output instead of text; a run that fails also writes its one-line summary to standard error'));

/**
 * The flags of a command that runs Checks: the repository and the entries to run.
 */
export interface RunFlags {
  readonly checks: Option.Option<readonly string[]>;
  readonly root: Option.Option<string>;
}
