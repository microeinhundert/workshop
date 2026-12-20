import { DecisionSchema, defineConfig, GIT_SAFETY, type HookInput, HookInputSchema, PUBLISHING } from '@microeinhundert/harness-kit';
import { Array, Duration, Effect, Layer, Option, pipe, String } from '@microeinhundert/harness-kit/effect';
import { NodeChildProcessSpawner, NodeFileSystem, NodePath } from '@microeinhundert/harness-kit/effect/platform-node';
import { ChildProcess, ChildProcessSpawner } from '@microeinhundert/harness-kit/effect/process';

/**
 * The answer of a Policy that has no objection.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

/**
 * The shell syntax that would let a listed command run or write more than itself: an operator, a redirection, a
 * substitution, a variable, quoting or an escape.
 */
const SHELL_SYNTAX = /[\n"$&'();<>\\`{|}]/u;

/**
 * The command line a Bash call runs, trimmed; none for a call that runs none.
 */
const commandLine = (input: HookInput) => {
  if (!HookInputSchema.guards.PreToolUse(input)) {
    return Option.none<string>();
  }

  return Option.map(input.toolInput.command, String.trim);
};

/**
 * Whether any of the patterns matches a text.
 */
const matchesAny = (patterns: readonly RegExp[]) => {
  return (text: string) => {
    return Array.some(patterns, (pattern) => {
      return pattern.test(text);
    });
  };
};

/**
 * The deny rules of `GIT_SAFETY` that refuse every merge of a pull request, whatever branch it merges into; the
 * `merge-target` Policy refuses only a merge into `main` instead. The auto-merge and GraphQL rules stay, since their
 * target cannot be read from the command.
 */
const MERGE_RULES = ['Bash(gh pr merge*)', 'Bash(gh api *pulls/*/merge*)'];

/**
 * The repository whose pull requests the `merge-target` Policy answers for.
 */
const REPOSITORY = 'microeinhundert/workshop';

/**
 * Whether a command line merges a pull request anywhere in it, also behind another command: `gh pr merge`, or a
 * `gh api` call on a pull request's `merge` endpoint that names a method, a field or an input (a call with none of
 * them only reads whether the pull request is merged).
 */
const mergesPullRequest = matchesAny([/\bgh\s+pr\s+merge\b/u, /\bgh\s+api\b(?=.*\bpulls\/[^\s/]+\/merge(?:\s|$))(?=.*\s(?:-X|--method|-f|-F|--field|--raw-field|--input)(?:\s|=|$))/u]);

/**
 * The one flag a `gh api` merge may carry besides its method: how the pull request is merged.
 */
const MERGE_METHOD_FIELD = '(?:-f|-F|--field|--raw-field) merge_method=(?:squash|merge|rebase)';

/**
 * The whole command lines that merge a pull request whose target can be checked, each with the pull request's number
 * as its one capture: `gh pr merge <n>` with only the flags that say how to merge, and
 * `gh api -X PUT repos/<this repository>/pulls/<n>/merge` with at most the merge method. No `--repo`, no `--auto`, no
 * `--admin`, no branch name or URL in place of the number.
 */
const CHECKABLE_MERGES = [
  /^gh pr merge (\d+)(?: (?:--squash|--merge|--rebase|--delete-branch|-s|-m|-r|-d))*$/u,
  new RegExp(`^gh api (?:-X|--method) PUT repos/${REPOSITORY}/pulls/(\\d+)/merge(?: ${MERGE_METHOD_FIELD})?$`, 'u'),
  new RegExp(`^gh api repos/${REPOSITORY}/pulls/(\\d+)/merge (?:-X|--method) PUT(?: ${MERGE_METHOD_FIELD})?$`, 'u'),
];

/**
 * The number of the pull request a merge command line names, when the line is one checkable merge with no shell
 * syntax around it; none otherwise.
 */
const mergedPullRequest = (line: string) => {
  if (SHELL_SYNTAX.test(line)) {
    return Option.none<string>();
  }

  return Array.findFirst(CHECKABLE_MERGES, (pattern) => {
    return pipe(
      line,
      String.match(pattern),
      Option.flatMapNullishOr((match) => {
        return match[1];
      }),
    );
  });
};

/**
 * What GitHub answers for a pull request's target, with the branch as its one capture: the marker keeps an error
 * message, which `gh` prints in place of the answer, from reading as a branch name.
 */
const BASE_BRANCH = /^base=(\S+)$/u;

/**
 * How long a stopped `gh` gets to exit before it is killed, as `PROCESS_GRACE` of `@microeinhundert/effect-kit`, which
 * the configuration does not import: it loads only the kit's own Effect.
 */
const PROCESS_GRACE = Duration.seconds(1);

/**
 * The processes of the `merge-target` Policy: Node's spawner, with the files and paths it needs.
 */
const PROCESSES = NodeChildProcessSpawner.layer.pipe(Layer.provide(Layer.mergeAll(NodeFileSystem.layer, NodePath.layer)));

/**
 * Gives an effect the processes it starts, built in a scope that lives as long as the effect (as `provideBuilt` of
 * `@microeinhundert/effect-kit` does).
 */
const withProcesses = <Success, Failure>(effect: Effect.Effect<Success, Failure, ChildProcessSpawner.ChildProcessSpawner>) => {
  return Effect.scopedWith((scope) => {
    return Effect.flatMap(Layer.buildWithScope(PROCESSES, scope), (context) => {
      return Effect.provideContext(effect, context);
    });
  });
};

/**
 * The branch GitHub says a pull request merges into; none when `gh` fails or answers anything else.
 */
const baseBranch = Effect.fnUntraced(function* (number: string) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const answer = ChildProcess.make('gh', ['api', `repos/${REPOSITORY}/pulls/${number}`, '--jq', '"base=" + .base.ref'], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  return yield* childProcessSpawner.string(answer).pipe(
    Effect.map((text) => {
      return pipe(
        text,
        String.trim,
        String.match(BASE_BRANCH),
        Option.flatMapNullishOr((match) => {
          return match[1];
        }),
      );
    }),
    Effect.orElseSucceed(() => {
      return Option.none<string>();
    }),
  );
}, withProcesses);

/**
 * A refused merge, with the one way on.
 */
const refusedMerge = (reason: string) => {
  return DecisionSchema.cases.Deny.make({
    fix: 'Ask the user to merge it: a merge into main is theirs.',
    reason,
  });
};

/**
 * Refuses the merge of a pull request into `main`, or of one GitHub does not say the target of.
 */
const targetDecision = Effect.fnUntraced(function* (number: string) {
  const base = yield* baseBranch(number);

  if (Option.isNone(base)) {
    return refusedMerge(`GitHub did not say which branch pull request #${number} merges into.`);
  }

  if (base.value !== 'main') {
    return ALLOW;
  }

  return refusedMerge(`Pull request #${number} merges into main.`);
});

/**
 * Refuses a merge into `main`, and a merge whose target it cannot read: one with no pull request number, with shell
 * syntax or another command around it, a flag beside how to merge, into another repository, or of a pull request
 * GitHub does not answer for. Any other Bash call passes. A merge inside a script file is out of its reach, as it was
 * out of the deny rules'.
 */
const mergeTargetDecision = Effect.fnUntraced(function* (input: HookInput) {
  const merge = Option.filter(commandLine(input), mergesPullRequest);

  if (Option.isNone(merge)) {
    return ALLOW;
  }

  const number = mergedPullRequest(merge.value);

  if (Option.isNone(number)) {
    return refusedMerge(`A merge is allowed only as one plain \`gh pr merge <number>\` or \`gh api -X PUT repos/${REPOSITORY}/pulls/<number>/merge\`, with no flag but how to merge, so its target can be checked.`);
  }

  return yield* targetDecision(number.value);
});

/**
 * Whether a command line is one the verifier may run, matched whole: the checks with no option that writes (`--fix`,
 * `-u`, `--write`), read-only git without `--output`, and the version of node.
 */
const isListedVerifierCommand = matchesAny([/^npm run (?:-s )?(?:check|lint|typecheck|test|fmt:check|boundaries)(?: --(?: --filter(?:=\S+)?| [^\s-]\S*)*)?$/u, /^git (?:status|diff|log|show)(?: (?!--output)\S+)*$/u, /^node (?:-v|--version)$/u]);

/**
 * Whether the verifier may run a command line: one listed command, with no shell syntax around it.
 */
const isVerifierCommand = (line: string) => {
  return !SHELL_SYNTAX.test(line) && isListedVerifierCommand(line);
};

/**
 * The verifier's refusal, whose reason lists the commands it may run.
 */
const VERIFIER_REFUSAL = DecisionSchema.cases.Deny.make({
  fix: 'Report the check to the main session instead of running it.',
  reason: 'The verifier only runs, each alone: npm run check|lint|typecheck|test|fmt:check|boundaries, with no option but -s and -- before the arguments and the --filter of turbo among them; git status|diff|log|show, without --output; node -v.',
});

/**
 * The verifier's Bash calls: a listed command passes, any other is refused, so the agent stays read-only whatever its
 * prompt says. Claude Code's own rules cannot tell one agent from another; the hook input's `agent_type` can.
 */
const verifierDecision = (input: HookInput) => {
  return Effect.succeed(Option.exists(commandLine(input), isVerifierCommand) ? ALLOW : VERIFIER_REFUSAL);
};

/**
 * Whether a command line runs CommonJS: `node -p` or `--print`, an inline `node -e` or `--eval` that calls `require`
 * without `--input-type=module`, and `node` on a `.cjs` file.
 */
const runsCommonJs = matchesAny([/\bnode\s+(?:\S+\s+)*?(?:-p|--print)\b/u, /\bnode\s+(?!(?:\S+\s+)*?--input-type=module)(?:\S+\s+)*?(?:-e|--eval)\s+\S*\brequire(?:\.resolve)?\s*\(/u, /\bnode\s+(?:\S+\s+)*?\S+\.cjs\b/u]);

/**
 * The refusal of a command that runs CommonJS, with the ES module form of the same command.
 */
const COMMONJS_REFUSAL = DecisionSchema.cases.Deny.make({
  fix: "Run inline Node as `node --input-type=module -e '…'` (print with `console.log`, import with `await import('…')`, resolve with `import.meta.resolve('…')`), and write a script as `<file>.mjs`.",
  reason: 'This command runs CommonJS, and the repository writes ES modules only.',
});

/**
 * Refuses a Bash command that runs CommonJS (AGENTS.md, "ES modules only"); every other call passes.
 */
const esModuleCommandDecision = (input: HookInput) => {
  return Effect.succeed(Option.exists(commandLine(input), runsCommonJs) ? COMMONJS_REFUSAL : ALLOW);
};

/**
 * The folder of the harness-kit package, relative to the repository root.
 */
const HARNESS_KIT = 'projects/harness-kit/packages/harness-kit';

/**
 * The folder of harness-kit's source.
 */
const HARNESS_KIT_SOURCE = `${HARNESS_KIT}/src`;

/**
 * The folder of harness-kit's docs, one file per slice of its public surface.
 */
const HARNESS_KIT_DOCS = `${HARNESS_KIT}/docs`;

/**
 * The files `whenChanged` wakes the docs check for: all of harness-kit's source, which the check narrows to its public
 * surface.
 */
const HARNESS_KIT_SOURCE_FILES = [`${HARNESS_KIT_SOURCE}/**`];

/**
 * The files of the source that changed since the diff base (committed, uncommitted or untracked) and make up the kit's
 * public surface, one per line: its published entries, its command line and flags, its configuration's Schema, the
 * constructors of its built-in Policies and the Schemas of their options, its presets and its protocol, the modules the
 * docs site's reference is generated from (`tooling/reference/` of the package). A change to one updates the kit's
 * docs in the same change (AGENTS.md).
 *
 * Each of them has a line that starts with the marker `// @public-surface` (as `carriesMarker` of
 * `@microeinhundert/workspaces` reads it), so no path is written here: a new module of the surface joins by its
 * marker, and a deleted one leaves the list. The markers are read by the check's command when it runs, never as the
 * configuration loads, which every hook call does: searching there loaded a second, unbundled Effect and walked the
 * folder on every tool call.
 */
const CHANGED_SURFACE = Array.join(
  [
    `{ git diff --name-only {diff_base} -- ${HARNESS_KIT_SOURCE}; git ls-files --others --exclude-standard -- ${HARNESS_KIT_SOURCE}; } | sort -u |`,
    'while IFS= read -r file; do',
    `if [ -f "$file" ] && grep -Eq '^// @public-surface([^A-Za-z0-9_-]|$)' "$file"; then echo "$file"; fi;`,
    'done',
  ],
  ' ',
);

/**
 * Fails when a surface file changed since the diff base and the kit's docs did not (neither a tracked file of the docs
 * folder differs from it nor a new one is there), naming each surface file that changed: the stop check blocks once
 * for each state of its output, so a later change to another surface file blocks again.
 */
const HARNESS_KIT_DOCS_CHECK = Array.join(
  [
    `changed="$(${CHANGED_SURFACE})";`,
    `if [ -n "$changed" ] && git diff --quiet {diff_base} -- ${HARNESS_KIT_DOCS} && [ -z "$(git ls-files --others --exclude-standard -- ${HARNESS_KIT_DOCS})" ]; then`,
    `echo "harness-kit's public surface changed, but ${HARNESS_KIT_DOCS} did not: update the slice's file in ${HARNESS_KIT_DOCS} (and the pages of projects/harness-kit/apps/docs/content/docs that cover it) in the same change, or say in the hand-off why no doc changes. Changed:";`,
    'echo "$changed";',
    'exit 1;',
    'fi',
  ],
  ' ',
);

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
 * The repository's Claude Code settings, which `harness-kit settings sync` writes into `.claude/settings.json`:
 *
 * - Claude Code's own permission rules deny the git and GitHub commands that lose work, rewrite a pushed branch, run
 *   around the git hooks or merge a pull request by auto-merge or GraphQL (`GIT_SAFETY`, without its two rules that
 *   refuse every merge), and publishing a package from a session (`PUBLISHING`; releases go through release-kit). The
 *   sync adds its own deny rules for this file, the settings and the kit's state.
 * - A merge of a pull request passes only as one plain command that names its number, and only when GitHub says it
 *   merges into a branch other than `main` (`merge-target`): a merge into `main` is the owner's.
 * - The `verifier` agent runs only its checks, read-only git and `node -v` (`verifier-commands`), since permission
 *   rules apply to every agent alike.
 * - A Bash command that runs CommonJS (`node -p`, `require` in an inline `node -e`, a `.cjs` file) is refused
 *   (`es-module-commands`): the repository writes ES modules only.
 * - At a session start, the checkout the session works in syncs its CodeGraph index, and is checked for workspace
 *   packages it would load from another checkout (`@microeinhundert/*` and the kit's own
 *   `@microeinhundert/harness-kit`) and, in a worktree, for a stale base and a full disk. A subagent started in a
 *   worktree, which gets no session start, gets the same two checks once, at its first Bash or editing call there.
 * - A worktree agent's call of the CodeGraph MCP tool, whose server serves the main checkout, must name the worktree
 *   as `projectPath`; the worktree gets its own index, built in the background or synced before the call.
 * - At a stop, a session that changed harness-kit's public surface but not its docs is reminded to update them, once
 *   for each state of the change.
 * - At a stop, a branch that changed a workspace a release-kit target ships, since it left `origin/main`, runs
 *   release-kit's changeset check, so a change that needs a changeset is not left to the pull request's advisory check.
 */
export default defineConfig({
  permissions: {
    deny: [...Array.difference(GIT_SAFETY, MERGE_RULES), ...PUBLISHING],
  },
  policies: [
    {
      events: ['PreToolUse'],
      failMode: 'closed',
      id: 'merge-target',
      run: mergeTargetDecision,
      timeout: Duration.seconds(10),
      tools: ['Bash'],
    },
    {
      agentTypes: ['verifier'],
      events: ['PreToolUse'],
      failMode: 'closed',
      id: 'verifier-commands',
      run: verifierDecision,
      timeout: Duration.seconds(1),
      tools: ['Bash'],
    },
    {
      events: ['PreToolUse'],
      failMode: 'open',
      id: 'es-module-commands',
      run: esModuleCommandDecision,
      timeout: Duration.seconds(1),
      tools: ['Bash'],
    },
    {
      id: 'codegraph',
      use: 'codegraph',
    },
    {
      id: 'workspace-links',
      use: 'workspace-links',
    },
    {
      id: 'worktree-health',
      use: 'worktree-health',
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
        when: 'always',
        whenChanged: HARNESS_KIT_SOURCE_FILES,
      },
      use: 'stop-command',
    },
    {
      id: 'release-changesets',
      options: {
        diffBase: [
          {
            mergeBase: 'origin/main',
          },
        ],
        run: RELEASE_CHECK,
        when: 'always',
        whenChanged: RELEASED_FILES,
      },
      use: 'stop-command',
    },
  ],
});
