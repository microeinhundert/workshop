import { type ConfigEntryInput, DecisionSchema, defineConfig, GIT_SAFETY, type HookInput, HookInputSchema, type PolicyEntryInput, PUBLISHING } from '@microeinhundert/harness-kit';
import { Array, Duration, Effect, Function, Layer, Option, pipe, String, Tuple } from '@microeinhundert/harness-kit/effect';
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
 * A space or a tab, as a pattern's source: the blank between two words of one line, which a line break is not.
 */
const BLANK = '[^\\S\\n]';

/**
 * Where a command starts on a line, as a pattern's source: at the line's start or after `;`, `&`, `|`, `(`, `{`, `!`
 * or a line break, past the words that run the command after them (`if`, `then`, `time`, `env`, `xargs`) with their
 * own options, the variables set in front of the program and the folders of the program's path.
 */
const COMMAND_START = `(?:^|[\\n;&|({!])${BLANK}*(?:(?:if|then|elif|else|while|until|do|time|exec|command|env|nohup|nice|sudo|caffeinate|npx|xargs)(?:${BLANK}+-[^\\s;&|]*)*${BLANK}+)*(?:[A-Za-z_]\\w*=[^\\s;&|]*${BLANK}+)*(?:[^\\s;&|({!]*/)?`;

/**
 * The longest command line the two Policies that search a line for a command read. Their patterns take time that
 * grows with the square of a line's length in the worst case, and a hook that answers late answers nothing, so a
 * longer line passes them unread; both fail open as it is.
 */
const READ_LIMIT = 10_000;

/**
 * The command line a Bash call runs, trimmed; none for a call that runs none, and for a line longer than the limit a
 * caller sets.
 */
const commandLine = (input: HookInput, limit = Number.POSITIVE_INFINITY) => {
  if (!HookInputSchema.guards.PreToolUse(input)) {
    return Option.none<string>();
  }

  return Option.filter(Option.map(input.toolInput.command, String.trim), (line) => {
    return line.length <= limit;
  });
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
 * The first capture of a pattern's match in a text; none where the pattern does not match or captured nothing.
 */
const firstCapture = (text: string, pattern: RegExp) => {
  return pipe(
    text,
    String.match(pattern),
    Option.flatMapNullishOr((match) => {
      return match[1];
    }),
  );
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
 * What may stand between two words of a `gh` command, as a pattern's source: white space, and in front of it a flag and
 * the words behind it up to the command's end, since `gh` takes a flag and its value anywhere (`gh -R <repository> pr
 * merge`). It reads at most twenty words, so that the search's time grows with the line's length and not its square.
 */
const GH_GAP = `(?:${BLANK}+-\\S*(?:${BLANK}+[^\\s;&|]+){0,19})?\\s+`;

/**
 * Whether a command line merges a pull request anywhere in it, also behind another command: `gh pr merge`, or a
 * `gh api` call that names, further along its line, a pull request's `merge` endpoint and a method, a field or an input
 * (a call with none of them only reads whether the pull request is merged). The first `gh api` of a line answers for
 * the later ones, since all they see is behind it too, so each line is read once.
 */
const mergesPullRequest = matchesAny([new RegExp(`\\bgh${GH_GAP}pr${GH_GAP}merge\\b`, 'u'), new RegExp(`^(?=(.*?\\bgh(?=${GH_GAP}api\\b)))\\1(?=.*\\bpulls/[^\\n/]*/merge(?![\\w-]))(?=.*\\s(?:-i*[XfF]|--(?:method|field|raw-field|input)))`, 'mu')]);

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
    return firstCapture(line, pattern);
  });
};

/**
 * What GitHub answers for a pull request's target, with the branch as its one capture: the marker keeps an error
 * message, which `gh` prints in place of the answer, from reading as a branch name.
 */
const BASE_BRANCH = /^base=(\S+)$/u;

/**
 * How long a stopped `gh` or `git` gets to exit before it is killed, as `PROCESS_GRACE` of
 * `@microeinhundert/effect-kit`, which the configuration does not import: it loads only the kit's own Effect.
 */
const PROCESS_GRACE = Duration.seconds(1);

/**
 * The processes of the `merge-target` and `worktree-stash` Policies: Node's spawner, with the files and paths it
 * needs.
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
 * What `gh` or `git` prints, trimmed, whatever status it exits with; it fails where the program cannot be started. It
 * runs as a process of the configuration's own: `ghRun` and `gitRun` of `@microeinhundert/git` would load a second,
 * unbundled Effect on every hook call.
 */
const printed = Effect.fnUntraced(function* (program: 'gh' | 'git', parameters: readonly string[]) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const answer = ChildProcess.make(program, parameters, {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  return yield* Effect.map(childProcessSpawner.string(answer), String.trim);
}, withProcesses);

/**
 * The branch GitHub says a pull request merges into; none when `gh` cannot be started, fails or answers anything else.
 * No answer needs no report of its own: the merge is refused for it, and the refusal says so.
 */
const baseBranch = (number: string) => {
  // oxlint-disable-next-line house/no-raw-git-command -- the kit's own Effect only, as `printed` says
  return Effect.map(Effect.orElseSucceed(printed('gh', ['api', `repos/${REPOSITORY}/pulls/${number}`, '--jq', '"base=" + .base.ref']), Function.constant('')), (text) => {
    return firstCapture(text, BASE_BRANCH);
  });
};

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
 * GitHub does not answer for. Any other Bash call passes, and so does the merge command's help, which merges nothing,
 * where it is the whole line. Out of its reach is a merge inside a script file, as it was out of the deny rules', one
 * whose words the line does not hold (a variable, an alias, another program), and one with an argument the search does
 * not read past: a line break in quotes in front of `merge`, the endpoint or the method, or, between two words of `gh`,
 * a `;`, `&` or `|` or more than twenty words.
 *
 * The search takes a quote, a backslash and a line's continuation out of the middle of a word, as the shell does, and
 * reads any other as a blank, as it does a line break after `gh`. So a merge with a quoted word or over continued lines
 * is found, and text that only quotes a merge is refused with it. In front of `gh` and `pulls/` and behind `api` and
 * `merge` a quote always ends the word, so that a merge in a quoted script (`sh -c"gh pr merge 5"`) is found too.
 */
const mergeTargetDecision = Effect.fnUntraced(function* (input: HookInput) {
  const merge = Option.filter(commandLine(input), Function.flow(String.replaceAll(/(?<=[\w/-])(?<!\b(?:api|merge))(?:\\\n|["'\\])+(?=[\w/]|(?<!\n)-)(?!gh\b|pulls\/)/gu, ''), String.replaceAll(/\\\n|["'\\]|(?<=\bgh)\s+/gu, ' '), mergesPullRequest));

  if (Option.isNone(merge) || /^gh pr merge (?:--help|-h)$/u.test(merge.value)) {
    return ALLOW;
  }

  const number = mergedPullRequest(merge.value);

  if (Option.isNone(number)) {
    return refusedMerge(`A merge is allowed only as one plain \`gh pr merge <number>\` or \`gh api -X PUT repos/${REPOSITORY}/pulls/<number>/merge\`, with no flag but how to merge, so its target can be checked.`);
  }

  return yield* targetDecision(number.value);
});

/**
 * A folder or file the verifier may name, as a pattern's source: an absolute path with no `..` in it, so the checkout
 * or worktree a check runs in is the one the command names.
 */
const PLAIN_PATH = '/(?!\\S*\\.\\.)\\S*';

/**
 * Whether a command line is one the verifier may run, matched whole: a check with no option that writes (`--fix`, `-u`,
 * `--write`), in the folder it runs from or the one `--prefix` names, given once in front of the script or behind it,
 * among them the root check's background form (`check:agent`, then `check:agent -- wait`); read-only git without
 * `--output`, there or in the folder `-C` names, of `rev-parse` and `branch` only the forms that print the tip's commit
 * and branch; the version of node; and the last lines of a file, for the verdict of an output longer than the Read tool
 * takes.
 */
const isListedVerifierCommand = matchesAny([
  new RegExp(`^npm run (?:-s )?(?!--prefix .* --prefix )(?:--prefix ${PLAIN_PATH} )?(?:check|check:agent|workspace:check|test:coverage|lint|typecheck|test|fmt:check|boundaries)(?: --prefix ${PLAIN_PATH})?(?: --(?: --filter(?:=\\S+)?| [^\\s-]\\S*)*)?$`, 'u'),
  new RegExp(`^git (?:-C ${PLAIN_PATH} )?(?:(?:status|diff|log|show)(?: (?!--output)\\S+)*|rev-parse (?:--short )?HEAD|branch --show-current)$`, 'u'),
  new RegExp(`^(?:node (?:-v|--version)|tail -n \\d+ ${PLAIN_PATH})$`, 'u'),
]);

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
  fix: 'Report the check to the orchestrator instead of running it.',
  reason:
    'The verifier runs only, each alone: npm run [-s] check|check:agent|workspace:check|test:coverage|lint|typecheck|test|fmt:check|boundaries [-- <words>|--filter], --prefix /<folder> before or after the script; git [-C /<folder>] status|diff|log|show (no --output)|rev-parse [--short] HEAD|branch --show-current; tail -n <count> /<file>; node -v.',
});

/**
 * The verifier's Bash calls: a listed command passes, any other is refused, so the agent stays read-only whatever its
 * prompt says. Claude Code's own rules cannot tell one agent from another; the hook input's `agent_type` can.
 */
const verifierDecision = (input: HookInput) => {
  return Effect.succeed(Option.exists(commandLine(input), isVerifierCommand) ? ALLOW : VERIFIER_REFUSAL);
};

/**
 * The body of a heredoc, with its opening line and its delimiter as the captures that stay: text a command reads, which
 * it does not run. A heredoc a shell reads (`sh`, `bash`, `zsh`) keeps its body, since the shell runs it, and a
 * here-string (`<<<`) is none.
 */
const HEREDOC_BODIES = /(?<!(?:^|[\n;&|(])\s*(?:ba|z)?sh\b[^\n]*)(?<!<)(<<-?\s*(["']?)([A-Za-z_]\w*)\2[^\n]*\n)[\s\S]*?\n[\t ]*\3(?=\n|$)/gu;

/**
 * The options of `node` in front of the one a form looks for, as a pattern's source: each starts with `-`, so the flag
 * of a script's own arguments (`node serve.mjs -p 3000`) is never read as node's, and the ones that load a module
 * (`-r`, `--import`) take the next word as their value.
 */
const NODE_OPTIONS = `(?:(?:(?:-r|--require|--import|--loader|-C|--conditions)${BLANK}+[^\\s;&|-][^\\s;&|]*|-[^\\s;&|]*)${BLANK}+)*?`;

/**
 * A form in which a command runs CommonJS: its name, and its pattern, which starts where a command starts and holds
 * the stretch of the line that shows the form as its first capture.
 */
const commonJsForm = (form: string, stretch: string) => {
  return Tuple.make(form, new RegExp(`${COMMAND_START}(node${BLANK}+${stretch})`, 'u'));
};

/**
 * The forms in which a command runs CommonJS: `node -p` or `--print`, an inline `node -e` or `--eval` whose script
 * calls `require` or assigns `module.exports` without `--input-type=module`, and `node` on a `.cjs` file. Each stays
 * within one command, so `mkdir -p` after a `node` call and a `node -p` inside a quoted search pattern are none of
 * them.
 */
const COMMONJS_FORMS = [
  commonJsForm('`node -p`', `${NODE_OPTIONS}(?:-pe?|--print)(?=[\\s="']|$)`),
  commonJsForm('`require` or `module.exports` in an inline `node -e`', `(?![^\\n]*--input-type=module)${NODE_OPTIONS}(?:-e|--eval)[\\s=]+(?:(["'])(?:(?!\\2)[\\s\\S])*?|\\S*?)\\b(?:require(?:\\.resolve)?\\s*\\(|module\\.exports\\b)`),
  commonJsForm('`node` on a `.cjs` file', `${NODE_OPTIONS}[^\\s;&|-][^\\s;&|]*\\.cjs(?=[\\s;&|)"']|$)`),
];

/**
 * How much of the line a refusal quotes.
 */
const QUOTED_STRETCH = 120;

/**
 * The refusal of a command line that runs CommonJS, which names the form, the stretch of the line that shows it and
 * the ES module form of the same command; none for a line that runs none. A heredoc's body is left out of the reading.
 */
const commonJsRefusalOf = (line: string) => {
  const run = pipe(line, String.replaceAll(HEREDOC_BODIES, '$1$3'));

  return Array.findFirst(COMMONJS_FORMS, ([form, pattern]) => {
    return Option.map(firstCapture(run, pattern), (stretch) => {
      return DecisionSchema.cases.Deny.make({
        fix: "Run inline Node as `node --input-type=module -e '…'` (print with `console.log`, import with `await import('…')`, resolve with `import.meta.resolve('…')`), and write a script as `<file>.mjs`.",
        reason: `This command runs CommonJS (${form}, at \`${pipe(stretch, String.slice(0, QUOTED_STRETCH))}\`), and the repository writes ES modules only.`,
      });
    });
  });
};

/**
 * Refuses a Bash command that runs CommonJS (AGENTS.md, "ES modules only"), naming the part that does; every other
 * call passes.
 */
const esModuleCommandDecision = (input: HookInput) => {
  return pipe(commandLine(input, READ_LIMIT), Option.flatMap(commonJsRefusalOf), Option.getOrElse(Function.constant(ALLOW)), Effect.succeed);
};

/**
 * The line up to its first command that changes the stash: `git stash`, behind any of git's own options, in every form
 * but the four that leave the stash as it is (`list`, `show`, `apply`, `create`). So a form git adds later is refused
 * until it is listed here.
 */
const STASHES = new RegExp(`^[\\s\\S]*?${COMMAND_START}git(?:${BLANK}+-[^\\s;&|]+(?:${BLANK}+[^\\s;&|-][^\\s;&|]*)?)*?${BLANK}+stash(?!${BLANK}+(?:list|show|apply|create)\\b)(?=[\\s;&|)]|$)`, 'u');

/**
 * The folders that decide where such a command runs, each a match, in the line up to it: the folder of every `cd` and
 * `pushd` in front of it, and the one each `-C` of the command itself names (a `-C` with no command's end after it).
 */
const STASH_FOLDERS = new RegExp(`(?<=(?:${COMMAND_START}(?:cd|pushd)|${BLANK}(?=-C[^\\n;&|]*$)-C)${BLANK}+["']?)[^\\s;&|"']+`, 'gu');

/**
 * The refusal of a stash in a linked worktree, with the two ways on.
 */
const STASH_REFUSAL = DecisionSchema.cases.Deny.make({
  fix: 'Shelve the work as a commit on a scratch branch (`git switch -c <branch>-shelf`, commit, switch back), and take an entry back with `git stash apply <hash>`, which keeps it.',
  reason: 'Every worktree of the repository shares one stash, so an entry made here is the next one another agent pops, and a pop here takes whichever entry is on top.',
});

/**
 * What git answers in a linked worktree when asked for its git dir and the repository's common one: two absolute
 * folders, one per line, that differ.
 */
const LINKED_WORKTREE = /^(\/[^\n]*)\n(?!\1$)\/[^\n]*$/u;

/**
 * Whether git runs in a linked worktree when moved through folders, each named from the one before, as `git -C`
 * reads them in a row. False where git answers anything else: in the main checkout, outside a repository, for a folder
 * that is not there, and from a git older than 2.31, which does not know `--path-format`. It fails where git cannot be
 * started.
 */
const isLinkedWorktree = (folders: readonly string[]) => {
  // oxlint-disable-next-line house/no-raw-git-command -- the kit's own Effect only, as `printed` says
  return Effect.map(printed('git', ['-C', ...Array.intersperse(folders, '-C'), 'rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir']), (text) => {
    return LINKED_WORKTREE.test(text);
  });
};

/**
 * Refuses a Bash command that changes the stash in a linked worktree (AGENTS.md, "Shelving work"): the folder the call
 * runs in, moved on through each `cd` in front of the command and each `-C` of it. In the main checkout, and where git
 * does not say (a folder written with `~` or a variable among them), the call passes, as every other call does; a git
 * that cannot be started is the Policy's own failure, which the kit reports and lets pass.
 */
const worktreeStashDecision = Effect.fnUntraced(function* (input: HookInput) {
  const stash = Option.flatMap(commandLine(input, READ_LIMIT), String.match(STASHES));

  if (Option.isNone(stash)) {
    return ALLOW;
  }

  const folders = pipe(stash.value[0], String.match(STASH_FOLDERS), Option.getOrElse(Array.empty<string>));

  if (yield* isLinkedWorktree([input.cwd, ...folders])) {
    return STASH_REFUSAL;
  }

  return ALLOW;
});

/**
 * A Policy written in this file, as `defineConfig` types it.
 */
type OwnPolicy = Exclude<ConfigEntryInput, PolicyEntryInput>;

/**
 * A Policy of this file that answers a Bash call before it runs: its id, whether a failure of its own refuses the call
 * (`closed`) or lets it pass (`open`), and its answer. Each gets the ten seconds the slowest of them needs, the one
 * that asks GitHub.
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
 * - The `verifier` agent runs only its checks, read-only git, `tail` and `node -v`, in the checkout it runs from or the
 *   folder the command names (`verifier-commands`), since permission rules apply to every agent alike.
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
    bashPolicy('merge-target', 'closed', mergeTargetDecision),
    {
      ...bashPolicy('verifier-commands', 'closed', verifierDecision),
      agentTypes: ['verifier'],
    },
    bashPolicy('es-module-commands', 'open', esModuleCommandDecision),
    bashPolicy('worktree-stash', 'open', worktreeStashDecision),
    kitPolicy('codegraph'),
    kitPolicy('workspace-links'),
    kitPolicy('worktree-health'),
    kitPolicy('shell-edits'),
    {
      id: 'harness-kit-docs',
      options: {
        diffBase: ['session-start', MAIN_MERGE_BASE],
        run: HARNESS_KIT_DOCS_CHECK,
        when: 'always',
        whenChanged: HARNESS_KIT_SOURCE_FILES,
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
