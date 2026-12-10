// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { rootFlag } from '@microeinhundert/kit-foundation';
import type { Option } from 'effect';

/**
 * `--root <folder>`: the project folder whose harness configuration and `.claude/settings.json` to use instead of those
 * at the repository root of `CLAUDE_PROJECT_DIR` or the working directory, for a caller that cannot run from the
 * project, such as `npx --prefix <worktree> harness-kit settings check`.
 */
export const RootFlag = rootFlag('The project folder whose harness configuration and .claude/settings.json to use instead of the repository root of CLAUDE_PROJECT_DIR or the working directory');

/**
 * The folders the `--plugin` and `--root` flags of a settings or configuration check name.
 */
export interface ScopeFlags {
  readonly plugin: Option.Option<string>;
  readonly root: Option.Option<string>;
}
