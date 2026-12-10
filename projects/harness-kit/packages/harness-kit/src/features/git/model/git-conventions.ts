// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import type { PolicyEntryInput } from '#src/features/config/model/define-config.ts';

/**
 * The git-conventions preset: the git and agent guards with their default options, as configuration entries a
 * configuration spreads into its `policies`. An id names one entry of a file, so a configuration changes an entry by
 * mapping over the preset (`{ ...entry, options: { … } }` for its id), or filters it out and writes its own:
 *
 * - `branch-name`: no commit on the repository's default branch (the one `origin/HEAD` names, else `main`); a branch's
 *   first commit only once it is named `<task type>/<issue key>-<slug>`.
 * - `push-target`: no push to a shared branch, nor to a branch that bypasses an open pull request's head.
 * - `stash-safety`: no `git stash pop`, `drop`, `clear` or `branch`.
 * - `commit-subject`: no subject that repeats an earlier commit or only restates the issue identifier.
 * - `readonly-agents`: the `Explore` agent neither stages, commits, pushes nor writes to the forge.
 * - `branch-switch`: no subagent switches the branch of the shared checkout.
 *
 * `merge-method` and `forge-guard` depend on a team's branches and stacks, so the preset leaves them out.
 */
export const GIT_CONVENTIONS: readonly PolicyEntryInput[] = [
  {
    id: 'branch-name',
    use: 'branch-name',
  },
  {
    id: 'push-target',
    use: 'push-target',
  },
  {
    id: 'stash-safety',
    use: 'stash-safety',
  },
  {
    id: 'commit-subject',
    use: 'commit-subject',
  },
  {
    id: 'readonly-agents',
    use: 'readonly-agents',
  },
  {
    id: 'branch-switch',
    use: 'branch-switch',
  },
];
