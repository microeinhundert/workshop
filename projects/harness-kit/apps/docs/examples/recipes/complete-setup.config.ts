import { defineConfig, GIT_SAFETY, PUBLISHING } from '@microeinhundert/harness-kit';

/**
 * The files that make up the project's public surface: its entry point and its command line.
 */
const PUBLIC_SURFACE = ['src/index.ts', 'src/cli/**'];

/**
 * Fails when `docs/` did not change since the diff base (no tracked file of it differs and no new one is there),
 * naming each public file that changed: the stop check blocks once for each state of its output, so a later change to
 * another public file blocks again.
 */
const DOCS_CHECK = `
  if git diff --quiet {diff_base} -- docs && [ -z "$(git ls-files --others --exclude-standard -- docs)" ]; then
    echo "The public surface changed, but docs/ did not: update the page that covers it in the same change, or say in the hand-off why no doc changes. Changed:";
    { git diff --name-only {diff_base} -- src/index.ts src/cli; git ls-files --others --exclude-standard -- src/index.ts src/cli; } | sort -u;
    exit 1;
  fi
`;

/**
 * A complete setup for an ordinary repository, from the session start to the stop:
 *
 * - Claude Code's permission rules deny the git commands that lose work, publishing a package, writes to the lockfile
 *   and to `secrets/`, and the sandbox confines every command to the project.
 * - At a session start, the checkout is checked for packages it would load from another checkout and, in a worktree,
 *   for a stale base and a full disk. A subagent started in a worktree gets the same two checks once, at its first Bash
 *   or editing call there.
 * - At a stop, a session that changed the public surface but not `docs/` is reminded to update them, once for each
 *   state of the change.
 */
export default defineConfig({
  permissions: {
    deny: [...GIT_SAFETY, ...PUBLISHING, 'Edit(/package-lock.json)', 'Edit(/secrets/**)'],
  },
  policies: [
    {
      id: 'workspace-links',
      use: 'workspace-links',
    },
    {
      id: 'worktree-health',
      use: 'worktree-health',
    },
    {
      id: 'docs-reminder',
      options: {
        diffBase: [
          'session-start',
          {
            mergeBase: 'origin/main',
          },
        ],
        run: DOCS_CHECK,
        whenChanged: PUBLIC_SURFACE,
      },
      use: 'stop-command',
    },
  ],
  sandbox: {
    enabled: true,
    failIfUnavailable: true,
  },
});
