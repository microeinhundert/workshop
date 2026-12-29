# Formatting

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** `format-on-edit` runs the project's formatter on the one file an edit changed, right after the edit. It never blocks: a formatter that refuses the file tells the agent why, a missing one tells it once in a session, and a slow one only leaves a note in Claude Code's debug log. `shell-edits` tells the agent which tracked files a Bash call changed, or may have changed, through a script or a stream editor, past the edit tools.

## An edited file is formatted, and a formatter never blocks

The constructor `format-on-edit` (P10, its rule `format-on-edit-rule.ts`, listed in `BUILT_IN_CONSTRUCTORS`) formats the one file an `Edit`, `MultiEdit` or `Write` changed: `{ "use": "format-on-edit", "id": "format", "options": { "formatters": [{ "preset": "standardrb" }, { "preset": "rubocop" }, { "glob": "**/*.ts", "run": ["node_modules/.bin/prettier", "--write", "{file}"] }], "deadlineMillis": 10000 } }`.

- **The first formatter that takes the file runs**: its `glob` (one or a list, relative to the folder the Policy works in, `PolicyRoot`) matches the file, and that folder holds its `whenFile`, if it names one, or any one of several. A written-out formatter's `run` is a program and its arguments, one of which holds `{file}`, the file's absolute path (a command without it is refused, so no formatter runs on the whole repository); `wrapIf: { file, prefix }` puts the prefix before the command where the folder holds that file; `missingHint` is what the note says to do when the program is missing.
- **Presets** (`{ "preset": … }`, whose `glob` and `whenFile` an entry may replace): `prettier` (`node_modules/.bin/prettier --write --ignore-unknown --log-level warn`, every file), `biome` (`node_modules/.bin/biome format --write`, where a `biome.json` is, by any of its four names), `oxfmt` (`node_modules/.bin/oxfmt --write`, every file, where the project configures oxfmt), `standardrb` (`standardrb --fix`, where `.standard.yml` is) and `rubocop` (`rubocop --autocorrect`, where a `.rubocop.yml` is, also below `.config/`) on Ruby files, both behind `bundle exec` only where a `Gemfile.lock` is, `gofmt` (`gofmt -w`) on Go files, `ruff` (`ruff format`) on Python files and `clang-format` on C, C++ and Objective-C files.
  - `clang-format` runs `clang-format -i --fallback-style=none` where `.clang-format` is, and reads the nearest one itself. The flag keeps its built-in style, LLVM's, off a file no `.clang-format` covers, also where an entry replaces `whenFile`.
  - `oxfmt` runs where a `.oxfmtrc.json`, `.oxfmtrc.jsonc`, `oxfmt.config.ts` or `oxfmt.config.mts` is (each name tried on oxfmt 0.82.0; no other extension of `oxfmt.config` is read), and reads the nearest one itself. Without one it would write its defaults, which nobody chose, so the Preset leaves the project alone.
  - A `vite.config.*` does not count for `oxfmt`, which reads its `fmt` block only when `vp` started it. A Vite+ project therefore keeps an `oxfmt.config.ts` that exports that block, as this repository's root does, or writes out a formatter that runs `vp fmt`.
  - `prettier` and `ruff` need no file, so they format with the tool's defaults in a project that configures neither of them. Each tool also reads its configuration from a file whose presence says nothing (`package.json`, `pyproject.toml`), so a list of file names cannot tell a configured project from one that is not, and asking for a dedicated file would leave configured projects unformatted. An entry's `whenFile` narrows the Preset, as `{ "preset": "ruff", "whenFile": "ruff.toml" }` does.
  - `rubocop`, `ruff` and `standardrb` get `--force-exclusion` or `--force-exclude`: each formats a file named on its command line though the project excludes it, unless told not to.
  - What the Presets of one tool or ecosystem share (globs, the files without which they are skipped, hints) is in `tool-ecosystems.ts`.
- **Only inside the folder**: a file that is no regular file, is missing, or lies outside the folder the Policy works in, a link out of it included (both are compared where the file system puts them), is left alone without a word. The formatter runs in that folder, with the hook's `PATH`.
- **In the checkout the file lies in** (`folderForFile`): a file in another working copy of the repository, such as the linked worktree of an agent whose session started in the main checkout, is formatted in the counterpart of the Policy's folder there, by the formatter and the configuration files that checkout holds. A worktree without `node_modules` so leaves the note of a missing program, where the main checkout's formatter would have run on the worktree's file. A file in another repository or in none is judged by the Policy's own folder.
- **It never blocks**: it allows every call and formats once the Policies have decided (`afterVerdict`), so `harness-kit explain` formats nothing.
- **A formatter that refuses the file tells the agent**: one that exits with a code other than 0, as on a file it cannot parse, leaves a note in the context of the call's answer (`tellAgent`, [A hook call runs every Policy that applies to it](hooks.md#a-hook-call-runs-every-policy-that-applies-to-it)) with the file, the exit code and the first ten lines the formatter wrote (`refusalNotes`, cut by `limitOutput` as a stop check's output is), and the edit stands. After a `Bash` call the first three refusals are told so and the others by name. The note says that the file may not be formatted, since RuboCop and Standard exit so after they formatted a file that keeps an offense they cannot correct. Exit code 0 leaves no note, whatever was printed.
- **The run ends with the formatter's exit** (`runFormatter`, `readUntil: 'exit'` of `runBoundedProcess`), so a daemon it starts, which holds its output, does not keep the call waiting.
- **A missing program tells the agent once** (`noteMissing`): a path such as `node_modules/.bin/prettier` is looked up relative to the folder, any other name on `PATH`. The first miss of a program in a session and a checkout, which has an install of its own, is a note for the agent with the hint (`format-on-edit: bundle is not on PATH, so the edited file was not formatted; …`), claimed as an entry of the session state below `missing-formatters/`; every later one goes to standard error, as does any where the session state cannot be written.
- **What goes to standard error** is in Claude Code's debug log: Claude Code hands the agent nothing a hook with exit code 0 writes there. A later miss, a formatter that cannot be started, one that a signal ends and one that outlasts `deadlineMillis` (10 seconds; the Policy's timeout is 3 seconds longer) leave a skip note there. It fails open, and no change of its options loosens a guardrail.
- **Finding the program** is `readyCommand`, which looks it up with `findProgram`, the kit's one program lookup: a program path below `node_modules/` is looked up in each module folder of the project's package manager (pnpm's `node_modules/.pnpm/node_modules` too), and `{install}` in a `missingHint` (the Node presets' "run {install}; a fresh worktree has no node_modules") is its install command, or, where the manager cannot be named, "the project's install command" with the reason. What a formatter shares with any tool of the project, such as a [linter](lint.md) (its fields, its command, its process, the text for a missing program), is `src/features/project-tool/`, which names no Policy: a caller passes what it did not do, and puts its own name before the text.

## Shell writes: `shellWrites` and `shellWritesLimit`

With `shellWrites: true` (default `false`) the Policy also runs for `Bash`, on `PreToolUse` and `PostToolUse` (its rule `format-on-edit-rule.ts`; the other tools' `PreToolUse` calls are ignored).

- **The mark** (`takeMark`, `src/features/format/api/shell-mark-store.ts`): before the call, the time, the folder its command starts in and each file `git status --porcelain -z --untracked-files=all` lists (ignored files are not listed) with its modification time, stored as an entry of `shell-marks/` in the session state (ADR 0012, `SessionState`).
  - **Whose mark it is** names the entry (`markName`): the Policy's id, the folder it works in and the `tool_use_id` Claude Code sends with the call's `PreToolUse` and `PostToolUse` (its hooks reference documents the field, read in December 2026). So `Bash` calls of one session that overlap, parallel tool calls or a subagent beside the main agent, each keep their own mark, and an entry limited to folders by `stack` or `whenFile`, which runs once in each folder a call writes in, keeps one for each.
  - Calls of a Claude Code that sends no id share the entry of their Policy and folder, the later `PreToolUse` replacing the earlier mark.
  - **Which checkout**: the one the call ran in (`callCheckout`), where the payload's `cwd` lies in a working copy of the session's repository: an agent in a linked worktree of a session that started in the main checkout is judged by its worktree, never by what other sessions change in the main checkout. A `cwd` in another repository or in none leaves the checkout of the folder the Policy works in. The mark keeps the checkout's root, so the survey after the call reads the same one wherever a `cd` left the shell, and nothing once the call removed it.
  - Outside a working copy no mark is taken, nor for a call the Verdict refuses, which never runs.
  - A call the user declines, or one that never ends, leaves its mark unused: each mark names its Policy, folder and call, and the next `Bash` call drops the Policy's marks taken over an hour before (`dropUnusedMarks`).
- **After the call** (`writtenSince`): the mark is read and removed, and the files listed now that the mark lacked, or whose modification time is later than the mark's (later than the mark's time for a file it lacked), are those the call wrote. Nothing is formatted while `MERGE_HEAD`, `CHERRY_PICK_HEAD`, `rebase-merge` or `rebase-apply` is in the git dir (`operationInProgress`).
- **Which are formatted**: the files inside the folder the Policy works in, or its counterpart in the checkout the call ran in, that a formatter takes, as for an edit; the formatter runs in that folder. When more than `shellWritesLimit` (50 when absent) remain, none is formatted and a skip note names the count. They are formatted four at a time, and the Policy's timeout holds three deadlines instead of one.

## Edits made through the shell: `shell-edits`

The constructor `shell-edits` (its rule `shell-edits-rule.ts`, listed in `BUILT_IN_CONSTRUCTORS`) tells the agent which tracked files a `Bash` call changed through code, with the step to edit them with the `Edit` and `Write` tools instead, since an edit made past them is never shown for review and the Policies that follow an edit never see it: `{ "use": "shell-edits", "id": "shell-edits", "options": { "editors": ["python3", "node", "sed", "perl"] } }`.

- **The mark** is format-on-edit's (`markWorkingCopy`, `src/features/format/lib/shell-marks.ts`): taken after the `PreToolUse` Verdict of a `Bash` call that runs, under the Policy's own id and folder, and read once by `writtenSince` after the call. The paths of the line are read from the folder the mark holds, since the payload's `cwd` after the call is where the command left the shell (`cd src && printf … > a.ts`).
- **The tracked files the call changed**: those `writtenSince` names that `git ls-files` lists (`trackedFiles`), so an untracked file and one git ignores, a build's outputs and an install, are never named, and none while a merge, a rebase or a cherry-pick is in progress.
- **Through code** (`editedFiles`), in two parts:
  - **Told**: the files the line tells it writes, through what wrote them: those it gives `tee`, `sponge` or a stream editor in place, and those a redirection writes (`>`, `>>`, never `<`).
  - **Guessed**: where a changed file is left that none of these wrote, and the line runs one of `editors` (by its name without a folder, as the shell parser reads the line, `screenedLine`) that may have written any file, the rest too, through the first such editor (`python3` for the rest of `sed -i s/1/2/ a.ts; python3 fix.py`).
- **The default `editors`** (`DEFAULT_EDITORS`) are interpreters, stream editors, `tee` and `sponge`, and leave out formatters, git, package managers and builds, whose writes are meant.
- **A stream editor that only filters writes no file**, so it does not count. Its arguments say which it does (`filtersOnly`; the files it edits in place, never its program or script, are those of `filesInPlace`, which the Policies that judge what a Bash call writes read, such as `new-file`):
  - `sed`, `gsed`, `awk` and `gawk` count only with an in-place option: `-i`, `--in-place` or the BSD `-I` for `sed`, the library `inplace` for `awk` (`-i inplace`).
  - `perl` and `ruby` are a filter only with `-n` or `-p` (which the `-a` and `-F` of `perl` turn on) and without `-i`. A script or a bare `-e` runs a program of its own, which may write any file as one of `python3` or `node` may, so it counts. The letters of a value that only an option's own word carries are no options, also in a cluster (`perl -0xFF fix.pl`, `perl -wd:Trace fix.pl`, `ruby -Kn fix.rb`, `sed -i.bak`): `ownValue` of the argument grammar names those options for each program.
  - A filter counts all the same where the line redirects into a file, or gives `tee` or `sponge` one, and moves or copies that one onto a file the call changed, since that is how a filter edits a file without an in-place option (`sed … a.ts > tmp && mv tmp a.ts`). A line that keeps a formatter's log and moves it, or copies some other file, names no filter that reads beside it (`npx vp fmt src > fmt.log; sed -n 1,5p fmt.log; mv fmt.log old.log`). A path the line does not tell (`"$f.tmp"` in a loop, `out/*.ts`, `a.ts{.tmp,}`, either one of a copy that `xargs` runs) may be the one.
  - `git mv` moves as `mv` does (`gitMove`), its paths read from the folder its `-C` names. Given a repository or a working tree (`--git-dir`, `--work-tree`, or their variables before the command), it tells only absolute paths; with `-n` it moves nothing.
- **`tee` and `sponge` write only the files they are given**, so they name those and no other file the call changed: `npx vp fmt src | tee fmt.log` names nothing. Where the line does not tell such a file (`tee "$f"` in a loop, `tee "$(…)"`, `tee src/*.ts`), it may be any, so they count as an editor of every file.
- **A stream editor in place writes only the files it is given** too (`editsInPlaceOnly`), so `sed -i s/1/2/ message.txt && npx vp fmt src` names nothing. It counts as an editor of every file where the line does not tell one of them (`sed -i … src/*.ts`, or `$FILES` that holds more than one), where `xargs` hands it more, and where the line moves or copies a file it edited onto a changed one (`sed -i … tmp; mv tmp a.ts`).
- **A command that runs on another host** (`ssh host 'sed -i …'`, `remote` of the `ScreenedCommand`) changes no file of this checkout, so no editor there counts, and neither does what it moves or redirects there.
- **The note** (`editedNote`) is a `Context` Decision of the call's `PostToolUse`, which Claude Code hands the agent. It refuses nothing and fails open.
  - Of the told files it says that the call changed them, through the editor or the redirection. Of the guessed ones it says that they changed and that the editor may have changed them, after the told ones where a call has both.
  - Each part names its first ten files, relative to the folder the Policy works in (its counterpart in the checkout the call ran in), and counts the rest.
  - The step comes last. Where the note only guesses, it opens with "If it did". `hint` replaces it in every note.

What it still names wrongly, all but the last as a guess (a file that both `sed -i` and a formatter wrote is told as `sed`'s):

- A line that runs an editor which may write any file (`node check.mjs`, `sed -i … src/*.ts`, `tee "$(…)"`), for every tracked file it changed that the line does not tell the writer of, a formatter's writes on the same line included.
- A filter that only reads, where the line puts what another program wrote onto a changed file (`git show HEAD:a.ts > tmp; cp tmp a.ts; sed -n 1,5p a.ts`), since the parser does not tell which command a redirection belongs to.
- A stream editor whose file the line moves onto a changed one, for the files a formatter wrote on the same line too (`sed -i … a.ts && git mv a.ts b.ts && npx vp fmt src`), also where the move came before the write (`git mv a.ts b.ts && sed … b.ts > a.ts && npx vp fmt src`), since the order of the commands is not compared.
- The call, for a file another process changed in the same checkout while it ran.

What it does not see:

- A file that the program of a stream editor names itself, beside one it edits in place too (`sed 'w a.ts'`, `sed -i 's/1/2/;w b.ts' a.ts`, `awk '{ print > "a.ts" }'`), and one that `xargs` hands `tee`.
- One that a program outside `editors` writes from a filter's output (`sed … a.ts | dd of=a.ts`), and one a line moves into place from what a program that is no filter printed (`jq . a.json | sponge tmp && mv tmp a.json`).
- A filter's output, or a file edited in place, that reaches its place in two moves (`sed … a.ts > x; mv x y; mv y a.ts`).
- An in-place option held in a variable the line does not set, or holds beside another (`sed $FLAGS …`).
- A file the line names through a symbolic link, since paths are compared as text.
- An editor that another program starts (`npm run codemod`, or `find src -exec sed -i … {} +`, whose `-exec` the parser does not read), unless that program is in `editors`.
- A file the line changed in another checkout than the one it ran in (`sed -i … <main checkout>/a.ts` from a worktree).

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                                | Where                        |
| ----------------------------------- | ---------------------------- |
| `format-on-edit`                    | `src/features/format/`       |
| What any tool of the project shares | `src/features/project-tool/` |
| `shell-edits`                       | `src/features/shell-edits/`  |

### Files named on this page

| Symbol                  | File                                                    |
| ----------------------- | ------------------------------------------------------- |
| `BUILT_IN_CONSTRUCTORS` | `src/features/format/lib/format-on-edit-constructor.ts` |
| its options             | `src/features/format/model/format-on-edit-options.ts`   |
| the presets             | `src/features/format/model/formatter-presets.ts`        |
| what presets share      | `src/features/project-tool/model/tool-ecosystems.ts`    |
| `runFormatter`          | `src/features/format/api/formatter-program.ts`          |
| `refusalNotes`          | `src/features/format/model/format-refusal.ts`           |
| `noteMissing`           | `src/features/format/lib/format-notes.ts`               |
| `tellAgent`             | `src/features/hook/lib/agent-notes.ts`                  |
| `readyCommand`          | `src/features/project-tool/lib/tool-command.ts`         |
| `findProgram`           | `src/shared/api/program-lookup.ts`                      |
| `takeMark`              | `src/features/format/api/shell-mark-store.ts`           |
| `markWorkingCopy`       | `src/features/format/lib/shell-marks.ts`                |
| `callCheckout`          | `src/features/project/lib/call-checkout.ts`             |
| `folderForFile`         | `src/features/project/lib/call-checkout.ts`             |
| `trackedFiles`          | `src/features/shell-edits/api/tracked-files.ts`         |
| `DEFAULT_EDITORS`       | `src/features/shell-edits/model/shell-edits-options.ts` |
| `screenedLine`          | `src/shared/model/screened-commands.ts`                 |
| `filtersOnly`           | `src/features/protection/model/stream-edits.ts`         |
| `editsInPlaceOnly`      | `src/features/protection/model/stream-edits.ts`         |
| `filesInPlace`          | `src/features/protection/model/stream-edits.ts`         |
| `editedFiles`           | `src/features/shell-edits/model/edited-files.ts`        |
| `editedNote`            | `src/features/shell-edits/model/edited-note.ts`         |
| `gitMove`               | `src/features/shell-edits/model/git-moves.ts`           |
