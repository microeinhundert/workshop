// oxlint-disable eslint/no-restricted-imports -- by path, not `#tooling/`: package.json, which maps it, is not denied

import { type ConfigEntryInput, defineConfig, GIT_SAFETY, type PolicyEntryInput, PUBLISHING } from '@microeinhundert/harness-kit';
import { Array, Duration } from '@microeinhundert/harness-kit/effect';

import { esModuleCommandDecision } from './tooling/harness/es-module-commands.ts';
import { mergeTargetDecision } from './tooling/harness/merge-target.ts';
import { worktreeStashDecision } from './tooling/harness/worktree-stash.ts';

/**
 * The deny rule for the modules this file imports, which decide as much as the file itself. The sync writes a rule for
 * the file alone, so the folder's stands here.
 */
const MODULES_RULE = 'Edit(/tooling/harness/**)';

/**
 * The deny rules of `GIT_SAFETY` that refuse every merge of a pull request, whatever branch it merges into; the
 * `merge-target` Policy decides each merge by its target instead, and refuses one into `main` unless the pull request
 * is low-risk. The auto-merge and GraphQL rules stay, since their target cannot be read from the command.
 */
const MERGE_RULES = ['Bash(gh pr merge*)', 'Bash(gh api *pulls/*/merge*)'];

/**
 * A Policy written in the repository's own code, as `defineConfig` types it.
 */
type OwnPolicy = Exclude<ConfigEntryInput, PolicyEntryInput>;

/**
 * A Policy of `tooling/harness/` that answers a Bash call before it runs: its id, whether a failure of its own refuses
 * the call (`closed`) or lets it pass (`open`), and its answer. Each gets the ten seconds the slowest of them needs,
 * the one that asks GitHub.
 */
const bashPolicy = (id: OwnPolicy['id'], failMode: OwnPolicy['failMode'], run: OwnPolicy['run']): OwnPolicy => {
  return {
    events: ['PreToolUse'],
    failMode,
    id,
    run,
    timeout: Duration.seconds(10),
    tools: ['Bash'],
  };
};

/**
 * A Policy of the kit, under its constructor's name and with its default options.
 */
const kitPolicy = <Name extends PolicyEntryInput['use']>(name: Name) => {
  return {
    id: name,
    use: name,
  };
};

/**
 * The base a stop check diffs the branch from: where it left `origin/main`.
 */
const MAIN_MERGE_BASE = {
  mergeBase: 'origin/main',
};

/**
 * The files `whenChanged` wakes the docs check for: the source of every project, which the check narrows to the
 * modules of a public surface.
 */
const PROJECT_SOURCE_FILES = ['projects/*/apps/*/src/**', 'projects/*/packages/*/src/**'];

/**
 * The check that the docs of every project moved with its public surface since the diff base: fails where a module
 * marked `// @public-surface` changed and no page of its project's docs site did, naming the docs and each module. The
 * stop check blocks once for each state of that output, so a later change to another module blocks again.
 *
 * The command finds the projects and reads the markers when it runs, never as this configuration loads, which every
 * hook call does: searching there loaded a second, unbundled Effect and walked a folder on every tool call.
 */
const DOCS_CHECK = 'npx --no-install repository-checks public-surface --base {diff_base}';

/**
 * The files a release depends on: every workspace (release-kit finds each target's feeding workspaces itself) and the
 * pending changesets.
 */
const RELEASED_FILES = ['apps/**', 'packages/**', 'projects/*/apps/**', 'projects/*/packages/**', '.changeset/**'];

/**
 * release-kit's pull request check over the branch's change: fails, naming each target, when a change to a workspace a
 * target ships has no changeset covering it, or when `.changeset/` is ambiguous. `MICROEINHUNDERT_SOURCE=true` has the
 * kit's launcher run release-kit from its source, so it needs no build.
 */
const RELEASE_CHECK = 'MICROEINHUNDERT_SOURCE=true node projects/release-kit/packages/release-kit/bin/release-kit.mjs check --base {diff_base}';

/**
 * The repository's Claude Code settings, which `harness-kit settings sync` writes into `.claude/settings.json`. The
 * answers of its own Policies are written in `tooling/harness/`, one module per Policy:
 *
 * - Claude Code's own permission rules deny the git and GitHub commands that lose work, rewrite a pushed branch, run
 *   around the git hooks or merge a pull request by auto-merge or GraphQL (`GIT_SAFETY`, without its two rules that
 *   refuse every merge), publishing a package from a session (`PUBLISHING`; releases go through release-kit), and
 *   editing the modules of `tooling/harness/`. The sync adds its own deny rules for this file, the settings and the
 *   kit's state.
 * - A merge of a pull request passes only as one plain command that names its number, and only when GitHub says it
 *   merges into a branch other than `main`, or into `main` as a low-risk pull request: its required checks passed on
 *   its head commit, its branch holds `main`'s tip, it changes a file and is small, no review asks for changes, it
 *   changes no guarded file and it is no release pull request (`merge-target`; `LOW_RISK` of `low-risk-merge.ts`
 *   holds the limits and the guarded paths). A merge into `main` names that head commit (`--match-head-commit <sha>`,
 *   or `-f sha=<sha>`), so that GitHub merges what the Policy read and nothing pushed after it. Every other merge
 *   into `main` is the owner's.
 * - A Bash command that runs CommonJS (`node -p`, `require` in an inline `node -e`, a `.cjs` file) is refused, with the
 *   part of the line that does (`es-module-commands`): the repository writes ES modules only.
 * - A Bash command that changes the stash in a linked worktree is refused, also behind a `cd` into one
 *   (`worktree-stash`): every worktree shares one stash.
 * - At a session start, the checkout the session works in syncs its CodeGraph index, and is checked for workspace
 *   packages it would load from another checkout (`@microeinhundert/*` and the kit's own
 *   `@microeinhundert/harness-kit`) and, in a worktree, for a stale base and a full disk. A subagent started in a
 *   worktree, which gets no session start, gets the same two checks once, at its first Bash or editing call there.
 * - A worktree agent's call of the CodeGraph MCP tool, whose server serves the main checkout, must name the worktree
 *   as `projectPath`; the worktree gets its own index, built in the background or synced before the call.
 * - After a Bash call that changed tracked files through an interpreter, a stream editor or a redirection, the agent
 *   is told which, and to edit them with the Edit and Write tools (`shell-edits`).
 * - At a stop, a session that changed the public surface of a project with a docs site, but not its docs, is reminded
 *   to update them, once for each state of the change (`public-surface` of `@microeinhundert/repository-checks`).
 * - At a stop, a branch that changed a workspace a release-kit target ships, since it left `origin/main`, runs
 *   release-kit's changeset check, so a change that needs a changeset is not left to the pull request's advisory check.
 */
export default defineConfig({
  permissions: {
    deny: [MODULES_RULE, ...Array.difference(GIT_SAFETY, MERGE_RULES), ...PUBLISHING],
  },
  policies: [
    bashPolicy('merge-target', 'closed', mergeTargetDecision),
    bashPolicy('es-module-commands', 'open', esModuleCommandDecision),
    bashPolicy('worktree-stash', 'open', worktreeStashDecision),
    kitPolicy('codegraph'),
    kitPolicy('workspace-links'),
    kitPolicy('worktree-health'),
    kitPolicy('shell-edits'),
    {
      id: 'public-surface-docs',
      options: {
        diffBase: ['session-start', MAIN_MERGE_BASE],
        run: DOCS_CHECK,
        when: 'always',
        whenChanged: PROJECT_SOURCE_FILES,
      },
      use: 'stop-command',
    },
    {
      id: 'release-changesets',
      options: {
        diffBase: [MAIN_MERGE_BASE],
        run: RELEASE_CHECK,
        when: 'always',
        whenChanged: RELEASED_FILES,
      },
      use: 'stop-command',
    },
  ],
});
