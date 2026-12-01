import { defineConfig } from '@studio/harness-kit';

/**
 * What the verifier reads when a command is refused: the commands it may run.
 */
const VERIFIER_COMMANDS = 'The verifier only runs: npm run check|lint|typecheck|test|fmt:check|boundaries, with no option but --filter and --; git status|diff|log|show, without --output; node -v.';

/**
 * The files of harness-kit that make up its public surface: its entries and command line, its configuration's Schema,
 * the constructors of its built-in Policies with their options, its presets, its protocol and its manifest. A change to
 * one updates the kit's docs in the same change (AGENTS.md).
 */
const HARNESS_KIT_PUBLIC_SURFACE = [
  'packages/harness-kit/package.json',
  'packages/harness-kit/src/app/**',
  'packages/harness-kit/src/features/config/model/harness-config.ts',
  'packages/harness-kit/src/features/*/lib/*-constructor.ts',
  'packages/harness-kit/src/features/*/lib/guard-constructors.ts',
  'packages/harness-kit/src/features/*/model/*-options.ts',
  'packages/harness-kit/src/features/*/model/*-operations.ts',
  'packages/harness-kit/src/features/command/model/command-presets.ts',
  'packages/harness-kit/src/features/command/model/command-table.ts',
  'packages/harness-kit/src/features/format/model/formatter.ts',
  'packages/harness-kit/src/features/git/model/git-conventions.ts',
  'packages/harness-kit/src/shared/model/protocol-message.ts',
];

/**
 * Fails, naming what to do, when the kit's docs did not change since the diff base: neither a tracked file of
 * `packages/harness-kit/docs/` differs from it nor a new one is there.
 */
const HARNESS_KIT_DOCS_CHECK = [
  'if git diff --quiet {diff_base} -- packages/harness-kit/docs && [ -z "$(git ls-files --others --exclude-standard -- packages/harness-kit/docs)" ]; then',
  'echo "harness-kit\'s public surface changed, but packages/harness-kit/docs did not: update the slice\'s file in packages/harness-kit/docs (and the guides in apps/docs/content/docs/guides) in the same change, or say in the hand-off why no doc changes.";',
  'exit 1;',
  'fi',
].join(' ');

/**
 * The repository's Claude Code hooks, which `harness-kit settings sync` writes into `.claude/settings.json`:
 *
 * - At a session start, the checkout the session works in syncs its CodeGraph index, and is checked for packages it
 *   would load from another checkout (`@studio/*`) and, in a worktree, for a stale base and a full disk.
 * - The `verifier` subagent runs only the repository's checks, read-only git commands and `node -v`, writes no file and
 *   sets no variable. The project's `PreToolUse` hook screens its calls, as it screens those of every agent, by the
 *   payload's `agent_type`.
 * - At a stop, a session that changed harness-kit's public surface but not its docs is reminded to update them, once
 *   for each state of the change.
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
    {
      id: 'harness-kit-docs',
      options: {
        diffBase: [
          'session-start',
          {
            mergeBase: 'origin/main',
          },
        ],
        run: HARNESS_KIT_DOCS_CHECK,
        whenChanged: HARNESS_KIT_PUBLIC_SURFACE,
      },
      use: 'stop-command',
    },
  ],
});
