// oxlint-disable eslint/no-restricted-imports -- by path, not `#tooling/`: package.json, which maps it, is not denied.

import { type ConfigEntryInput, defineConfig, GIT_SAFETY, type PolicyEntryInput, PUBLISHING } from '@microeinhundert/harness-kit';
import { Array, Duration } from '@microeinhundert/harness-kit/effect';

import { briefAttributionDecision } from './tooling/harness/brief-attribution.ts';
import { esModuleCommandDecision } from './tooling/harness/es-module-commands.ts';
import { mergeTargetDecision } from './tooling/harness/merge-target.ts';
import { missingScriptDecision } from './tooling/harness/missing-script.ts';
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
 * A Policy of `tooling/harness/` as {@link bashPolicy} makes one, but for the calls that hand a text to an agent or a
 * session: Claude Code's tools that start or message an agent or run a workflow of them, and the desktop app's that
 * start a session, message one or move a task into one.
 */
const handOffPolicy = (id: OwnPolicy['id'], failMode: OwnPolicy['failMode'], run: OwnPolicy['run']): OwnPolicy => {
  return {
    ...bashPolicy(id, failMode, run),
    tools: ['Agent', 'SendMessage', 'Workflow', 'mcp__ccd_session__hand_off_to_session', 'mcp__ccd_session__start_session', 'mcp__ccd_session_mgmt__send_message'],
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
 * The folder of the stage: C++, C# and shaders beside the TypeScript of its command line.
 */
const STAGE = 'projects/perihelion/apps/stage';

/**
 * A command of the stage's own command line, by the npm script that runs it, since it runs only in the stage's folder
 * and a formatter or a linter starts at the repository's root. It takes a path from the root too.
 */
const stageCommand = (script: string, ...parameters: readonly string[]) => {
  return Array.make('npm', 'run', '-s', '--prefix', STAGE, script, '--', ...parameters);
};

/**
 * The code of the stage's command line, which decides what each of its linters finds: its source, and the manifest that
 * maps the source's imports.
 */
const STAGE_CLI_CODE = 'projects/perihelion/packages/stage-cli/{package.json,src/**}';

/**
 * The stage's C++, C# and shaders: the folders and endings its command line reads sources from.
 */
const STAGE_SOURCES = `${STAGE}/{Shaders,Source}/**/*.{cpp,cs,h,ush,usf}`;

/**
 * The style the stage's sources are laid out in, the one file its command line reads for that beside them.
 */
const STAGE_STYLE = `${STAGE}/.clang-format`;

/**
 * What decides the stage's clang-tidy findings: its C++ with the shader headers it includes, and the files that say how
 * each translation unit is analysed, the `.clang-tidy` of a folder of tests among them.
 */
const STAGE_ANALYSED = Array.make(`${STAGE}/Source/**/*.{cpp,h}`, `${STAGE}/Shaders/**/*.ush`, `${STAGE}/Source/**/*.{Build,Target}.cs`, `${STAGE}/**/.clang-tidy`, `${STAGE}/*.uproject`);

/**
 * What tells a built stage, as `--if-built` does: the file the compiler writes beside a source it compiled, here the
 * runtime module's own, which git ignores. Until a source has one, the lint of the stage passes unchecked, so it runs
 * again once this one is there. The build's list of modules in `Binaries/` would not do: it reads the same after every
 * build, and is still there where `Intermediate/` is deleted, which makes the stage unbuilt again.
 */
const STAGE_BUILT = `${STAGE}/Intermediate/Build/Mac/arm64/UnrealEditor/Development/Perihelion/PerihelionModule.cpp.d`;

/**
 * The most translation units clang-tidy checks at a stop: about five minutes of them on a quiet Mac. A change that
 * reaches more blocks the stop with the command to run by hand.
 */
const STAGE_UNITS = 100;

/**
 * The files whose change can bring a lint finding: the TypeScript and JavaScript, and the JSON it is checked with (a
 * manifest, a `tsconfig.json`, data it imports).
 */
const LINTED_FILES = '**/*.{js,json,mjs,ts,tsx}';

/**
 * Lints the packages the files it is given lie in, and prints those that fail alone. Vite+ has no filter for what
 * changed since a commit, and it prints the packages that pass too, which would hide a finding behind the limit of the
 * output on a branch that changed many.
 */
const LINT_CHANGED_PACKAGES = Array.join(
  [
    `set -- $(printf '%s\\n' "$@" | sed -nE 's#^((apps|packages|projects/[^/]+/(apps|packages))/[^/]+)/.*#--filter=./\\1#p' | sort -u);`,
    '[ "$#" -eq 0 ] && exit 0;',
    'printed=$(node_modules/.bin/vp run --no-bail --if-present --log grouped "$@" lint 2>&1) && exit 0;',
    `printf '%s\\n' "$printed" | awk 'BEGIN { RS = ""; ORS = "\\n\\n" } !/Lint passed: 0 problems\\.$/';`,
    'exit 1',
  ],
  ' ',
);

/**
 * How long the linters of a stop may take together: the lint of every package with nothing in the cache of Vite+ (about
 * a minute on the owner's Mac), then clang-tidy over {@link STAGE_UNITS}, both at half their speed, as beside another
 * session's build, and some room.
 */
const LINT_TIMEOUT = Duration.minutes(15);

/**
 * The program that keeps the owner's Dashboard up to date, by its name under `adapters`.
 */
const DASHBOARD_KEEPER = 'dashboard-keeper';

/**
 * How long the Dashboard's keeper may take for one call: it starts Node only for a call that may change what the owner
 * sees, which takes well under a second on a quiet Mac.
 */
const KEEPER_TIMEOUT = Duration.seconds(5);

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
 * - A Bash command that runs `npm run -s <script>` where the folder's `package.json` has no such script gets a note
 *   that says so (`missing-script`), and runs: npm itself prints nothing then, which reads as a pass behind a pipe.
 * - A hand-off to an agent or a session, a start or a message, that gives it an attribution line for its commits is
 *   refused (`brief-attribution`): each signs with its own.
 * - At a session start, the checkout the session works in syncs its CodeGraph index, and is checked for workspace
 *   packages it would load from another checkout (`@microeinhundert/*` and the kit's own
 *   `@microeinhundert/harness-kit`) and, in a worktree, for a stale base and a full disk. A subagent started in a
 *   worktree, which gets no session start, gets the same two checks once, at its first Bash or editing call there.
 * - A worktree agent's call of the CodeGraph MCP tool, whose server serves the main checkout, must name the worktree
 *   as `projectPath`; the worktree gets its own index, built in the background or synced before the call.
 * - After a Bash call that changed tracked files through an interpreter, a stream editor or a redirection, the agent
 *   is told which, and to edit them with the Edit and Write tools (`shell-edits`).
 * - A file an edit changed, or a Bash call that exits with 0 wrote (`lint --fix`, a generator), is formatted right
 *   after it (`format`): the stage's C++, C# and shaders by the stage's own pinned clang-format, where the kit's Preset
 *   would run whatever version the machine has, and every other file by the kit's `oxfmt` Preset. That writes what
 *   `vp fmt` writes and passes over what it ignores, since the root `oxfmt.config.ts` hands it the format settings of
 *   `vite.config.ts`.
 * - After a Bash call that changes what the owner's Dashboard shows (a pull request opened, merged or closed, an issue
 *   closed, a ticket taken), the session is told to store it there (`dashboard-keeper-calls`), and a stop is held once
 *   for what is not stored yet (`dashboard-keeper-turns`). Where the machine does not hold the address of the page,
 *   neither says anything.
 * - At a stop of the session, what changed since it began is linted (`lint`), one linter after another, the quick ones
 *   first: the layout, the shaders and the comments of the stage's sources, the packages with a changed file (without
 *   those that depend on them, which the root check lints), and the stage's clang-tidy where the checkout holds a
 *   built stage, which runs again once the stage is built. They are one entry since stop checks run side by side, and
 *   the last two each take every core. A subagent's stop runs none of them.
 * - At a stop, a session that changed the public surface of a project with a docs site, but not its docs, is reminded
 *   to update them, once for each state of the change (`public-surface` of `@microeinhundert/repository-checks`).
 * - At a stop, a branch that changed a workspace a release-kit target ships, since it left `origin/main`, runs
 *   release-kit's changeset check, so a change that needs a changeset is not left to the pull request's advisory check.
 */
export default defineConfig({
  adapters: {
    [DASHBOARD_KEEPER]: {
      executable: './projects/owner-dashboard/packages/cli/bin/dashboard-keeper',
      timeoutMillis: Duration.toMillis(KEEPER_TIMEOUT),
    },
  },
  permissions: {
    deny: [MODULES_RULE, ...Array.difference(GIT_SAFETY, MERGE_RULES), ...PUBLISHING],
  },
  policies: [
    bashPolicy('merge-target', 'closed', mergeTargetDecision),
    bashPolicy('es-module-commands', 'open', esModuleCommandDecision),
    bashPolicy('worktree-stash', 'open', worktreeStashDecision),
    bashPolicy('missing-script', 'open', missingScriptDecision),
    handOffPolicy('brief-attribution', 'open', briefAttributionDecision),
    kitPolicy('codegraph'),
    kitPolicy('workspace-links'),
    kitPolicy('worktree-health'),
    kitPolicy('shell-edits'),
    {
      id: 'format',
      options: {
        formatters: [
          {
            glob: STAGE_SOURCES,
            run: stageCommand('fmt:source', '{file}'),
          },
          {
            preset: 'oxfmt',
          },
        ],
        shellWrites: true,
      },
      use: 'format-on-edit',
    },
    {
      failMode: 'open',
      id: 'dashboard-keeper-calls',
      options: {
        adapter: DASHBOARD_KEEPER,
        events: ['PostToolUse'],
        tools: ['Bash', 'mcp__*db_write*'],
      },
      use: 'external',
    },
    {
      failMode: 'open',
      id: 'dashboard-keeper-turns',
      options: {
        adapter: DASHBOARD_KEEPER,
        events: ['Stop'],
      },
      use: 'external',
    },
    {
      id: 'lint',
      options: {
        diffBase: ['session-start', MAIN_MERGE_BASE],
        linters: [
          {
            glob: STAGE_SOURCES,
            rerunOn: [STAGE_CLI_CODE, STAGE_STYLE],
            run: stageCommand('fmt:source', '--check', '{files}'),
          },
          {
            glob: STAGE_SOURCES,
            rerunOn: STAGE_CLI_CODE,
            run: stageCommand('shaders'),
          },
          {
            glob: STAGE_SOURCES,
            rerunOn: STAGE_CLI_CODE,
            run: stageCommand('comments', '--since', '{diff_base}'),
          },
          {
            glob: LINTED_FILES,
            missingHint: 'run {install}; a fresh worktree has no node_modules',
            run: ['sh', '-c', LINT_CHANGED_PACKAGES, 'lint', '{files}'],
          },
          {
            glob: STAGE_ANALYSED,
            rerunOn: [STAGE_CLI_CODE, STAGE_BUILT],
            run: stageCommand('unreal:lint', '--since', '{diff_base}', '--if-built', '--at-most', `${STAGE_UNITS}`),
          },
        ],
        output: {
          maxLineChars: 600,
        },
        when: 'always',
      },
      timeoutMillis: Duration.toMillis(LINT_TIMEOUT),
      use: 'lint-on-stop',
    },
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
