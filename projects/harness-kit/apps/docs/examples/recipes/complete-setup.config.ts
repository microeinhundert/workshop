import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * What the verifier reads when a command is refused: the commands it may run.
 */
const VERIFIER_COMMANDS = 'The verifier only runs: npm run lint|typecheck|test|fmt:check, with no option but --; git status|diff|log|show, without --output; node -v.';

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
 * - At a session start, the checkout is checked for packages it would load from another checkout and, in a worktree,
 *   for a stale base and a full disk. A subagent started in a worktree gets the same two checks once, at its first Bash
 *   or editing call there.
 * - The `verifier` subagent runs only the project's checks, read-only git commands and `node -v`, writes no file and
 *   sets no variable.
 * - At a stop, a session that changed the public surface but not `docs/` is reminded to update them, once for each
 *   state of the change.
 *
 * The kit's own `self-protection` and `hook-bypass` Policies run beside them, with no entry: they keep every agent from
 * rewriting the hook settings or the configuration.
 */
export default defineConfig({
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
      id: 'verifier-commands',
      options: {
        agentTypes: ['verifier'],
        allow: ['npm run lint', 'npm run typecheck', 'npm run test', 'npm run fmt:check', 'git status', 'git diff', 'git log', 'git show', 'node'],
        default: 'deny',
        denyArgs: ['--output(?:=.*)?'],
        denyAssignments: true,
        denyWrites: true,
        message: VERIFIER_COMMANDS,
      },
      use: 'command-policy',
    },
    {
      // The allow-list above admits `npm run <check>` by its words, which leave options out: this table refuses every
      // option but `--`, so no argument passed on to a check writes files (`--fix`, `-u`, `--write`).
      id: 'verifier-npm',
      options: {
        agentTypes: ['verifier'],
        denyArgs: ['-(?!-$).*'],
        message: VERIFIER_COMMANDS,
        tool: 'npm',
      },
      use: 'command-policy',
    },
    {
      // The allow-list above admits `node` by its program alone, since `-v` is an option: this table admits no argument
      // but the version flag.
      id: 'verifier-node',
      options: {
        agentTypes: ['verifier'],
        denyArgs: ['(?!-v$|--version$).*'],
        message: VERIFIER_COMMANDS,
        tool: 'node',
      },
      use: 'command-policy',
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
});
