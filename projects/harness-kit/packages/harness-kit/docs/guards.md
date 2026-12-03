# Git, agent and forge guards

Part of the [`@microeinhundert/harness-kit` documentation](../README.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** eight guards read the git and forge commands a Bash call would run and refuse the risky ones: commits and pushes to shared branches, dropped stashes, merges only people make. The file guards go further and let a shell command through only when they can prove where it writes.

## Git, agent and forge guards read the commands a Bash call would run

Eight constructors (`spec.md` P5, P6, P8) screen Bash calls; none is on by default. Like every built-in, a guard's constructor holds only its options and matchers, and its rule (`<name>-rule.ts` in its slice, such as `src/features/git/lib/push-target-rule.ts`) loads on the first call a configured guard judges ([A hook call loads only what answering it needs](bin.md#a-hook-call-loads-only-what-answering-it-needs)).

Each reads the command line through `@microeinhundert/harness-kit-shell-syntax` (`screenedCommands`, on the command helpers of `src/shared/model/command-words.ts`: substitutions and wrapped scripts included, the substitutions of an unquoted heredoc body included, quoted text, heredoc bodies fed to other programs and backticked prose excluded) and each git command through `gitCommands`, which reads git's global options with `gitInvocation` and places the command: its folder after `cd`, `pushd` and each `-C`, from the payload's `cwd`, and the git dir and work tree of `--git-dir`, `--work-tree`, `GIT_DIR` and `GIT_WORK_TREE`.

A line the parser reads only in part is judged on the commands it recovered, and a refusal of it says so (`bashRule`).

The guards ask two things outside the call:

- **The repository**, through `GitReads`: one `git` process per question, at most 5 seconds each; tests give a stand-in with `GitReads.of`. An answer other than exit 0 (an unset setting, an unknown ref, no repository) and a missing folder read as none. A git that cannot start, is ended by a signal or runs out of time fails with `GitReadFailed`, so the guard's fail mode decides the call (closed for all but `commit-subject`).
- **The forge**, through the configuration's `forge` adapter (`Forge`): its `pr_list` and `pr_get`, and its `classify_command` (`classifyWords`). Classifying falls back to GitHub's CLI as `ghCommandKind` reads it when no adapter is configured or set up, or the adapter does not classify; any other failure to classify counts as `unreadable`.

- **`branch-name`** refuses a commit on a shared branch (`protectedBranches`, by default the repository's default branch alone: the one `<forgeRemote>/HEAD` names, else `main`, read by `defaultBranch`) unless a merge is in progress or the same line opened a branch first in an unbroken `&&` chain in the same working copy (`allowOnProtectedWhen`), and a branch's first commit (`checkOn`, counted from the first `baseCandidates` revision that exists, by default the default branch on `forgeRemote`, then locally: `origin/main`, `main`) when its name, without its copy suffixes (`copies`: `-2`, `-onto-<target>`), is not `<task type>/<issue key>-<slug>` (`taskTypes`, `slugPattern`), naming the one fault. Every regular expression of the options (`slugPattern`, `exempt`, `keyPattern`, `copies.worktreeSuffix`) is checked by `RegExpTextSchema`, so one that does not compile makes the configuration invalid. `exempt` patterns, `deployBranches` and the project's deploy branches pass; a repository that neither has `forgeRemote` (`origin`) configured nor holds refs of it (`refs/remotes/origin/…`), a detached `HEAD` and a folder outside a repository are left alone, while one that holds its refs without the remote, such as a clone whose remote was removed, is judged with the default shared branches.
- **`push-target`** judges every push of a line. Gate 1 refuses a refspec that writes a shared branch (`protectedBranches`, by default the default branch of the remote the push names, as for `branch-name`; `HEAD` and `@` read as the current branch, `heads/<name>` and `refs/heads/<name>` as `<name>`), a `--mirror` push (it writes every ref of the remote), an `--all` or `--branches` push when a local branch is shared or git does not list them, a bare push from one or from a branch whose upstream is one, a named branch `push.default=upstream` sends to one, and, unless `unknownLocation: 'allow'`, a push whose branch depends on a folder it cannot place; a dry run passes (`allowDryRun`). Gate 2 (`pullRequestHead`) refuses a push to a branch that carries the issue key of the one open pull request for that key without being its head (a `-2` copy of it, a third branch), naming the head; deploy branches, `exempt` prefixes (`assets/`), branches without a key, deletions and copies for another `-onto-` target pass, and so does a push when the forge is missing, fails, takes longer than `timeoutMillis` or answers with `limit` pull requests.
- **`stash-safety`** refuses the stash subcommands that drop entries (`refuse`, default `pop`, `drop`, `clear`, `branch`), naming the first written, how many entries the shared stack holds and whether a linked worktree shares it, and prescribing `git stash apply`; a stash outside a repository passes unless the command names its repository.
- **`commit-subject`** (`PostToolUse`, fails open) objects, through Claude Code's block, to a new commit whose subject repeats one of the branch's earlier commits or only restates the branch's slug (`rules`), asking for `git commit --amend`; fix-ups (`skipPrefixes`) and merge commits pass. The branch's own commits start at `origin/HEAD`, else at the first `baseCandidates` revision that exists (default `origin/main`).
- **`merge-method`** refuses a `git merge` or `gh pr merge` whose method a rule forbids onto its target (`rules: [{ onto: ['staging', 'stage/*'], forbid: ['squash'] }]`): the branch a line switched to before the merge, else the one checked out, or the pull request's base from the forge's `pr_get`, refused too when the forge cannot tell it.
- **`readonly-agents`** refuses `git add`, `commit` and `push` (`git`) and any forge command that is not a read (`forgeWrites`) from the agents of `agentTypes` (default `Explore`; an `--agent` main thread of that type too). **`branch-switch`** refuses `git switch` and a `git checkout` that moves `HEAD` (`-b`, `--detach`, `-`, a word that names a branch, tag or commit where it runs, or an expansion) from subagents (`forbid: 'subagents' | 'all' | 'none'`); file restores pass.
- **`forge-guard`** refuses a command the forge classifies as `merge` or `approve` (`refuse`), and one it cannot read (`unreadable`); its entry's `stack` keeps it to one stack, such as `kustomize`.

`GIT_CONVENTIONS` (exported by `@microeinhundert/harness-kit`) is the preset of `branch-name`, `push-target`, `stash-safety`, `commit-subject`, `readonly-agents` and `branch-switch` with their defaults, to spread into `policies`; an id names one entry of a file (`requireUniqueIds`), so a configuration changes an entry by mapping over the preset or filters it out and writes its own, and only an `extend` replaces an entry by its id, which may only tighten it; `merge-method` and `forge-guard` depend on a team's branches and stacks and are left to the configuration.

The guards' tests run real git in temporary repositories. The test helpers run it through `@microeinhundert/test-kit`'s hermetic `git`, and every git the code under test spawns (`GitReads`, the push and branch checks) reads the run's own empty global configuration and no system one: Vitest's global setup sets `GIT_CONFIG_GLOBAL` to a temporary file it removes when the run ends, never `/dev/null`, and `GIT_CONFIG_NOSYSTEM=1`, so a developer's or a CI runner's settings (signing, `push.negotiate`, aliases, the default branch) cannot change a test.

## The file guards let a Bash call through only when they can resolve it

`self-protection` ([Self-protection](protection.md)) and `protected-paths` ([Paths](paths.md)) guard files from shell writes, and deliberate evasion is in scope: they promise more than catching an agent's mistakes, so they do not keep a list of forms to refuse.

A Bash call goes through on its own only when every write it can make resolves to literal paths outside the guarded files and it evaluates no data as code; a write that resolves into a guarded file is refused, and anything they cannot resolve gets an `Ask` Decision, which the hook answers as Claude Code's permission prompt (`permissionDecision: "ask"`, [Only the codec knows Claude Code's wire format](hooks.md#only-the-codec-knows-claude-codes-wire-format)) with a reason that names each construct and why (`unresolvedQuestion`); when both ask about one call, the user sees one question that lists each construct once and what both guard.

A guard with nothing to guard (every `self-protection` area off) asks nothing. Both read the command through `shellWrites`, which walks it once with `@microeinhundert/harness-kit-shell-syntax`'s `commandLineWalk` and reads every script it runs: its own, and those of `sh -c`, `eval` and a heredoc, here-string or pipe into a shell; one on a remote host (`ssh host '…'`) writes nothing here.

- **Resolved** (`requireWordValue` and `requireTextValue`, the one definition): a write target is resolved when every part of it is text as written or a variable whose value the line gives literally (`knownValues`): `HOME` or `CLAUDE_PROJECT_DIR` of the hook's environment while no script of the line binds them, or a variable the script binds exactly once, with a plain assignment that runs unconditionally before the write (a top-level statement of its own, not after `&&` or `||`, not in a pipe or the background), to a value that stays one word (no blank, pattern, quote or expansion). A relative target needs the folder its command runs in, and lands on the path from that folder and from every folder the line runs commands in, since a `cd` before it may fail, and a brace expansion lands on each of its alternatives, a group that spans a slash too (`{.claude/settings.json,x}`; `braceAlternatives`; which gives up past 256 alternatives; and the write asks) (`requireLandingPaths`). A `protected-paths` glob is read the same way. One hook call reads its command once for both guards (`ShellWritesRead`). Text bash evaluates (arithmetic, a subscript, an offset, `${!x}`, `${x@P}`, a `-v` test, `unset`, `read`, `printf -v`, `declare`) is resolved when each variable it reads is one of bash's own numbers, a trusted variable, or one every binding of which leaves a literal value or a number and one of which sets it first (`evaluationKnown`).
- **Quoted text is literal**: the walk gives a command's arguments with their quotes removed, so `'$TURBO_ROOT$'` and `$TURBO_ROOT` read alike, and gives each word of an invocation (`Invocation.words`) with whether it expands. An argument text with a `$` or a backtick that every word of the invocation holding it quotes or escapes (`literalTexts`) is read as the literal text it is: a `sed -i 's/x/$TURBO_ROOT$/' turbo.json` resolves its operands as `s/x/$TURBO_ROOT$/` and `turbo.json`, with no expansion to ask about or refuse. A text that any word of the invocation expands stays an expansion. The refusal of a write whose target an expansion builds names the form, the text and the place of the guarded area the text names (`its text names \`.claude/settings\``).
- **Refused**: a resolved write into a guarded file, from any folder it may land in, a removal of a folder that holds one (`protected-paths` reads its globs as path patterns; `segmentsMeet`); a command hidden in text a script of the line evaluates (`hiddenCode`); a write whose target an expansion builds from text that names a guarded file (`substitutedWrites`); and raw text the parser cannot read that names one next to a word that may write (its `liveText`, which keeps an unquoted heredoc body's substitutions and leaves out a body that runs nothing; `hook-bypass` matches the same text).
- **Asked**: a write target holding a command or process substitution, arithmetic, a parameter operator (`${d:0}`, `${d/a/b}`, `${!d}`, `${d@P}`, `${d[0]}`) or a variable with no known value (set by `read`, `mapfile`, a loop, an earlier call, `${d:=…}`, a `NAME=value` before a command, bound twice or conditionally, or holding a value that splits); a relative write after a `cd` the guards cannot follow; a pattern (`*`, `?`, `[…]`, `{a,b}`, `{1..3}`) that may name a guarded file (`patternWrite`); evaluated text reading a variable with no known value (`unknownEvaluations`); `eval`, `source` and `.`, a `trap` or `alias` that keeps code, bash 5.3's `${ …; }`, a shell whose `-c` script, heredoc, here-string or piped input an expansion builds or that reads its script from its input, a binding of `PS0`–`PS4`, `PROMPT_COMMAND`, `BASH_ENV`, `ENV` or `CDPATH`; `xargs` or `find -exec` running a command that writes the files they feed it, and `find -delete`; a program an expansion or a pattern names; and a command the parser reads only in part.
- **Passed**: everything else, a call with no write and no evaluated data in particular, `echo "$(date)"`, `ls $HOME` and the commands of a working session: git, the package manager's scripts, the repository's gates and reads ("lets the commands of a working session through").

What a program writes by itself (`git checkout -- <file>`, an interpreter, a build tool) is outside what the file guards read: they see the shell line and the file utilities it runs (redirections, `tee`, `cp`, `mv`, `install`, `rsync`, `ln`, `dd`, `rm`, `truncate`, `shred`, `sed -i`, `perl -i`, `ruby -i`, `touch`, the file a `find -fprint`, `-fprint0`, `-fprintf` or `-fls` writes its list into, and `chmod`, `chown` and `chgrp`, which change a file's mode or owner and reach below a folder as a removal does); programs are the job of the permission rules and of `command-policy`.

An array assignment (`x=(…)`, `x+=(…)`, through `declare`, `local` or `typeset`) and a `select` loop are read like other words and loops: the substitutions of an element run, the variable it sets has no known value, and the index of an `[index]=` element of an indexed array is evaluated text (`arrayEvaluated`). So is the subscript of an element assignment (`a[0]=x`, `a[$i]+=y`), unless the line declares the array associative (`declare -A m; m[$key]=v`), whose subscripts bash expands as text (`associativeNames`); the substitutions of a subscript run like any other word's, the variable has no known value afterwards, and the value it held before still counts as one it may hold.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                                   | Where                                           |
| -------------------------------------- | ----------------------------------------------- |
| The git guards                         | `src/features/git/`                             |
| The agent guards                       | `src/features/agents/`                          |
| The forge guard                        | `src/features/forge/`                           |
| The shell guards' reading of a command | `src/features/protection/`, `src/shared/model/` |

### Files named on this page

| Symbol                         | File                                                             |
| ------------------------------ | ---------------------------------------------------------------- |
| `spec.md`                      | `src/features/git/lib/guard-constructors.ts`                     |
| `screenedCommands`             | `src/shared/model/screened-commands.ts`                          |
| `gitCommands`                  | `src/shared/model/git-commands.ts`                               |
| `bashRule`                     | `src/features/git/lib/bash-guard.ts`                             |
| `GitReads`                     | `src/features/git/api/git-reads.ts`                              |
| `classifyWords`                | `src/features/forge/lib/command-classification.ts`               |
| `branch-name`                  | `src/features/git/lib/branch-name-rule.ts`                       |
| `protectedBranches`            | `src/features/git/lib/git-facts.ts`                              |
| `RegExpTextSchema`             | `src/shared/model/regexp-text.ts`                                |
| `push-target`                  | `src/features/git/lib/push-target-rule.ts`                       |
| `push-target`                  | `src/features/git/lib/protected-push-gate.ts`                    |
| `pullRequestHead`              | `src/features/git/lib/pull-request-head-gate.ts`                 |
| `readonly-agents`              | `src/features/agents/lib/`                                       |
| `forge-guard`                  | `src/features/forge/lib/forge-guard-rule.ts`                     |
| `@microeinhundert/harness-kit` | `src/features/git/model/git-conventions.ts`                      |
| its tests                      | `tests/helpers/git-config-isolation.ts`                          |
| its tests                      | `tests/helpers/git-config-isolation.test.ts`                     |
| `unresolvedQuestion`           | `src/features/protection/lib/tool-call-writes.ts`                |
| `shellWrites`                  | `src/features/protection/model/shell-writes.ts`                  |
| `requireWordValue`             | `src/features/protection/model/write-resolution.ts`              |
| `{.claude/settings.json,x}`    | `src/shared/model/glob-match.ts`                                 |
| `requireLandingPaths`          | `src/features/protection/model/line-resolution.ts`               |
| `ShellWritesRead`              | `src/features/protection/lib/tool-call-writes.ts`                |
| `evaluationKnown`              | `src/features/protection/model/evaluated-values.ts`              |
| `protected-paths`              | `src/features/protection/model/protected-areas.ts`               |
| `unknownEvaluations`           | `src/features/protection/model/hidden-code.ts`                   |
| `CDPATH`                       | `src/features/protection/model/code-constructs.ts`               |
| `find -delete`                 | `src/features/protection/model/fed-commands.ts`                  |
| —                              | `tests/features/protection/lib/self-protection-rule.ask.test.ts` |
| `tee`                          | `src/features/protection/model/argv-writes.ts`                   |
| `arrayEvaluated`               | `src/features/protection/model/evaluated-text.ts`                |
| `requireUniqueIds`             | `src/features/config/model/config-extension.ts`                  |
| `associativeNames`             | `src/features/protection/model/associative-arrays.ts`            |
