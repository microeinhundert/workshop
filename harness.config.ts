import { defineConfig } from '@studio/harness-kit';

/**
 * What the verifier reads when a command is refused: the commands it may run.
 */
const VERIFIER_COMMANDS = 'The verifier only runs: npm run check|lint|typecheck|test|fmt:check|boundaries, with no option but --filter and --; git status|diff|log|show, without --output; node -v.';

/**
 * The repository's Claude Code hooks, which `harness-kit settings sync` writes into `.claude/settings.json`:
 *
 * - At a session start, the checkout the session works in syncs its CodeGraph index, and is checked for packages it
 *   would load from another checkout (`@studio/*`) and, in a worktree, for a stale base and a full disk.
 * - The `verifier` subagent runs only the repository's checks, read-only git commands and `node -v`, writes no file and
 *   sets no variable. The project's `PreToolUse` hook screens its calls, as it screens those of every agent, by the
 *   payload's `agent_type`.
 *
 * The kit's own `self-protection` and `hook-bypass` Policies run beside them.
 */
export default defineConfig({
  policies: [
    {
      id: 'codegraph',
      use: 'codegraph',
    },
    {
      id: 'workspace-links',
      options: {
        scope: '@studio/',
      },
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
        allow: ['npm run check', 'npm run lint', 'npm run typecheck', 'npm run test', 'npm run fmt:check', 'npm run boundaries', 'git status', 'git diff', 'git log', 'git show', 'node'],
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
      // option but `--` and turbo's `--filter`, so no argument passed on to a check writes files (`--fix`, `-u`,
      // `--graph=…`, `--write`).
      id: 'verifier-npm',
      options: {
        agentTypes: ['verifier'],
        denyArgs: ['-(?!-$|-filter(?:=.*)?$).*'],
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
  ],
});
