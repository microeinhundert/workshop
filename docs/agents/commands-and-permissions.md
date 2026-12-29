# Commands and permissions

Claude Code screens every tool call with the rules of [`.claude/settings.json`](../../.claude/settings.json), written from [`harness.config.ts`](../../harness.config.ts) and [`tooling/harness/`](../../tooling/harness/), whose comments say what each refuses and why.

## Merging

Merge with one plain command in one of these forms. The `merge-target` Policy asks GitHub about the pull request the command names, and refuses any merge whose target it cannot read (no number, shell syntax around it, `--repo`, `--auto`).

- **Into any branch but `main`**: `gh pr merge <number> --squash` or `gh api -X PUT repos/microeinhundert/workshop/pulls/<number>/merge -f merge_method=squash`.
- **Into `main`, a [low-risk](work-tracking.md#a-low-risk-pull-request) one alone**: the same command with the full hash of the head commit the checks passed on, `--match-head-commit <sha>` or `-f sha=<sha>`.

## What is refused

- **A denial is final.** Do not reach a denied command another way (a script, an alias, another tool, another agent), and do not run for an agent what was refused to it. Say what you needed on the ticket, as a [question](loop.md#a-sessions-comments) where the owner has to decide it.
- **A step only the owner can take gets an issue of its own**, such as an edit to a denied file, labelled `ready-for-human` and [assigned to the owner](issue-tracker.md#conventions). Its body holds everything the owner needs without opening another page: the whole text of each file to copy into place (not a diff), the commands to run after it, and the checks that proved the text. A proposed configuration is proven before it is in place, by the kit's suites run on the folder that holds it (the kit's `AGENTS.md` says how). A subagent reports the need, and its session files the issue.
- **A declined call.** Where the owner's reason names a part, rewrite that part and run it again. A refusal by auto mode that names no rule or reason is no hint to reword the call: stop, leave the files as they are, and put on the ticket which call was refused, its exact message and the exact text you wanted to write.

## Shell

The Bash tool runs zsh on the owner's Mac.

- **Code in files, run by path.** Put a multi-step script, or anything holding a `$` or a backtick, in a file in the scratchpad and run it with one plain command (`python3 -I <file>`, `node <file>`, `git commit -F <file>`). Without `-I` a scratch file named like a standard-library module shadows it.
- **Inline Node is an ES module**: run it as `node --input-type=module -e '…'` (there is no module form of `node -p`), and read a manifest with `import manifest from "<package>/package.json" with { type: "json" }`.
- **Chain with `&&` after `cd`**, so a failed `cd` stops the line.
- **Name a script's folder with `--prefix`.** `npm run -s <script>` where no such script exists exits 1 with no output, which reads as a pass behind a pipe: write `npm run -s <script> --prefix <folder>`, and drop `-s` when a script prints nothing at all.
- **Every path its own word.** zsh passes an unquoted `$FILES` as one argument: write the files out or pipe a list through `xargs`.
- **Quote a `?`**, which zsh reads as a glob, and name a scratch function with more than one letter: the owner's profile defines one-letter aliases.
- **`log` is a builtin of zsh**: read the system log with `/usr/bin/log`.

## Searching

Search with the Grep tool or `git grep`; `grep` in the agent's Bash is ugrep, which stops on an unescaped `)` or `{`.

- **An installed package**: `git grep` passes over ignored files without a word. Search `node_modules` with the Grep tool and a path, or `git grep --no-index <pattern> -- node_modules/effect/src`.
- **`git grep -E` knows no `\b`, `\s`, `\d` or `\w`** and finds nothing for them on macOS, without an error: use `-P` or `-w`.
- **A pathspec starts at the current folder**, and one written from the root matches nothing, without an error: write `':(top)packages/git'`.

## Waiting

- **A long run goes in the background** (`run_in_background`), which reports when it exits; wait on a condition with the Monitor tool over a loop that counts its rounds, and bound a command with `/usr/bin/timeout <seconds>`. A foreground call that runs long is moved to the background and returns early: wait for its report and read no result before it. In a subagent that happens after about 180 s, whatever `timeout` it asked for.
- **Wait for a process by its PID** (`kill -0 <pid>`). A waiter on `pgrep -f <pattern>` matches other waiters, so two wait for each other without end.
- **Stop what you started**, by its task or process id, and only your own. Its address dies with it, so none goes into a pull request.
- **Measure with the repository's own tool** where it has one: numbers from two tools do not compare.
- **The scratchpad is emptied at a restart**: what a pull request rests on is kept in the checkout's git-ignored output folder or in the pull request.

## Editing

- **Through the Edit and Write tools**, never `sed -i`, `perl -pi` or interpreter code, so the edit is reviewable and the `PostToolUse` Policies see it. Both tools drop the spaces at the end of a line in every file but Markdown: end the new text on another character.
- **The harness formats** each file an edit, or a Bash call that exits with 0, wrote. Run `npx vp fmt <files>` yourself after a Bash call that failed, ran in the background, wrote more than 50 files or wrote into another checkout, during an unfinished merge, rebase or cherry-pick, and in a checkout without `node_modules`.
- **The harness lints** the packages you changed when a session ends its turn, and blocks the stop with what it finds. It leaves dependent packages to CI. A subagent's end runs none of it: a subagent lints what it changed itself.
