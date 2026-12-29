# Linting

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** `lint-on-stop` runs the project's linters when the agent ends its turn, each on the changed files it takes, and blocks the stop with everything they found. A linter is data, as a formatter is, and stands on the same primitives ([ADR 0045](../../../docs/adr/0045-linters-are-data-on-the-primitives-of-formatters.md)).

## The changed files are linted when a turn ends

The constructor `lint-on-stop` (its rule `lint-on-stop-rule.ts`, listed in `BUILT_IN_CONSTRUCTORS`) is a stop check on `scopedStopAnswer` ([Session state](session.md)): `{ "use": "lint-on-stop", "id": "lint", "options": { "linters": [{ "glob": "**/*.ts", "run": ["node_modules/.bin/eslint", "{files}"], "missingHint": "run {install}" }, { "glob": "**/*.ts", "run": ["node_modules/.bin/tsc", "--noEmit"], "findings": "tsc" }], "diffBase": ["session-start", { "mergeBase": "origin/main" }], "output": { "maxLines": 120, "maxLineChars": 300 }, "subagentTypes": ["builder"], "when": "touched" } }`, only `linters` required.

- **What changed** is what `stop-command` judges (`stopDiffBase`, `stopChanges`): committed since the first of `diffBase` git finds, plus uncommitted, plus untracked, relative to the folder the Policy works in. Where git finds no base, the changes since `HEAD` count.
- **Which linters run** (`plannedLinters`): in the order written, each whose `glob` takes a changed file and whose `whenFile` the folder holds, one name or several of which any one will do (`runsIn`). All of them run, one after another, whichever fail, so one answer holds every finding. A stop where none takes a file passes without running anything.
- **A linter's command** is a program and its arguments, run without a shell by `toolProcess`, in the folder, with the hook's `PATH`. The argument `{files}` stands for the files the linter takes, each an argument of its own; `{diff_base}` anywhere in another argument is the commit. `{files}` as the program or inside a longer word is refused where the configuration is decoded, since it would never be filled.
  - Only a regular file that still exists inside the folder is passed (`regularFileWithin`): a deleted file, a submodule and a link out of the folder are not. A path that starts with a dash or an `@` is passed behind `./` (`fileArgument`), so no linter reads it as an option or as a response file, a file of more arguments. A formatter needs no such guard: its `{file}` is an absolute path.
  - A list whose names take more than 128 KiB is linted in batches (`linterRuns`), each its own run, all of them even after one fails.
  - It is judged when it exits (`runBoundedProcess` of `@microeinhundert/effect-kit` with `readUntil: 'exit'`, as a formatter is): a daemon it leaves running, which holds its output open, does not hold the stop. What it wrote is read to the end, so its last lines are judged too; a daemon that goes on writing there costs the stop two seconds at most. What it leaves in its own process group is stopped, as after every command the kit runs.
  - A command without `{files}` runs once when a file its `glob` takes changed. There a deleted file counts too, since a deletion can break what is left (a type check).
- **Presets** (`{ "preset": … }`, whose `glob` and `whenFile` an entry may replace) are the rows of `LINTER_PRESETS`, each command from the [research note](../../../docs/research/linter-commands.md), which says why each flag is there. None corrects a file, and a changed file the project tells the tool to ignore fails none of them.
  - `rubocop` and `standardrb` run behind `bundle exec` where a `Gemfile.lock` is (`wrapIf`), and `rubocop`, `standardrb` and `ruff` need a flag to leave an excluded file alone when it is named on their command line. `ruff` and `standardrb` turn off a fix the project's configuration turns on; RuboCop has no flag for that.
  - `go-vet` and `tsc` name no file, so each runs once for the folder when a file its `glob` takes changed. `tsc` checks nothing where `tsconfig.json` only lists `references`: such a project writes the linter out with `-b`.
  - `biome`, `eslint` and `oxlint` take every file, since each knows itself which it reads, and pass on warnings alone, as a project grades its rules by severity. To fail on them, a project writes the linter out.
  - `biome` and `rubocop` are skipped without one of the names their tool reads its configuration from (`BIOME_MARKERS`, `RUBOCOP_MARKERS`). `eslint`, `oxlint` and `ruff` need no file: a skip would hide a project whose configuration has a name the kit does not know, and ESLint exits with 2 where it finds none.
  - **What a Preset needs of the project beyond a file it is skipped without** is its `needs`, which the generated reference prints. `eslint` needs a flat configuration and ESLint 8.51: its `--no-warn-ignored` is no option under an `.eslintrc` file, where ESLint would also lint every changed file it is given, whatever its extension. It is not skipped there, for the reason above: the stop is held by a linter that could not run, with ESLint's own words, and such a project writes the linter out.
  - `clang-tidy` runs `clang-tidy --quiet --use-color=false --warnings-as-errors=* {files}` on C, C++ and Objective-C sources where `.clang-tidy` is, with the finding shape `clang-tidy`. It takes no header, since a header is no translation unit: it is checked through the sources that include it. clang-tidy finds the compile database itself, in the folder of a source or above; a project that keeps it in a build folder, or grades its checks with `WarningsAsErrors`, writes the linter out.
- **The answer** (`lintAnswer`): a linter passes with exit code 0, unless what it wrote says that it left a file unchecked (`uncheckedFiles`). Anything else is a problem (`LintProblem`): a failed run with its command, exit code and output; a run that could not lint, by its exit code, by the signal that ended it or because it could not be started; a missing program with its hint (`missingProgramText`). A command longer than 20 words is cut in the message. Each output, standard error after standard output, is shortened by `limitOutput` with the options' limits; the whole of them, each below its command, is kept in the session state entry `stop-output/<id>.log`, which the message names and a pass removes.
- **An exit code is findings or trouble** (`failedProblem`). A linter names the codes that say it found something (`findingsExitCodes`, the option `findingsExitCode`), and any other but 0 says that it could not run: the agent is told to make it run, not to fix the files.
  - The linter names its findings and not its trouble, since findings are the short list that a tool documents. Trouble has codes nobody lists, some of them another program's: `bundle exec` ends with 7 for a gem that is not installed, as in a fresh worktree, and Biome's launcher with 128 and the signal that ended the tool.
  - Every Preset names its codes, from the [research note](../../../docs/research/linter-commands.md). One that a tool uses for both counts as findings, so a wrong configuration of `biome`, `clang-tidy`, `go-vet`, `oxlint`, `standardrb` or `tsc` still reads as findings, with the tool's own words below.
  - A linter written out without it has every code but 0 count as findings. So must one whose code is a sum of what it found, as Pylint's is.
- **A finding is shown once** where the linter names its finding shape with `findings`; a linter with none has every line shown. `FINDING_READERS` holds a reader for each shape, by the shape's name.
  - A reader says what makes two findings the same one (`identity`, read from the line a finding starts with), which lines belong to the finding above them (`continues`), and what is said after the first line of a finding that stands for repeats (`mark`). `foldFindings` keeps the first of the same findings with its lines and drops the others with theirs; the log keeps them all.
  - `tsc` compares the message alone, so one message at 17 places is one finding with `[+16 more locations, same message]`, and one at two places has `[+1 more location, same message]` (`countedNoun`). `clang-tidy` compares the whole first line, its place included: units that reach a header by different relative paths, or that `run-clang-tidy` lints apart, report the same place again. The notes below may differ from unit to unit; the first one's are kept.
  - The prefix a task runner writes before each line (`web:lint: `) is split off first. Its last part is never a number, or `include/shared.h:4:10: ` would be read as one and what is left would be no finding to fold. Lines of several tasks may come in turns, so what is dropped is tracked for each task.
  - Folding changes what the agent reads and nothing else: the state below never holds an output.
  - **A file left unchecked** is the second thing a reader knows of a linter's output (`unchecked`: the line that says so, and what to do about it). clang-tidy exits with 0 where its compile database is empty and prints `Skipping <file>. Compile command not found.` for each source, and it has no option that fails then ([the research note](../../../docs/research/linter-commands.md#the-compile-database)). A database that lists other sources serves a new one too, and one that is missing or broken has clang-tidy check without flags, so neither skips a source.
- **At whose end**: the main agent's, and that of a subagent whose type `subagentTypes` names, none by default. A subagent is linted for its own Touches, in the working copy it ends in, from the commit it started at ([Two stop checks](session.md#two-stop-checks-a-command-scoped-to-the-change-and-saved-work) says how, and what git cannot tell apart). It takes the subagent's time, and so its parent's.
- **Each linter blocks once per state**, and is remembered apart from the others: its record (`LinterRecord`) is a session state entry of its own, `linters/<fingerprint of the entry's id, the folder, the linter's command and globs, and the subagent that ends>`, written as soon as the linter has ended (`judgeLinter`).
  - The state of a linter (`linterState`) is the folder, its command as written with the commit `{diff_base}` stands for, each changed file its result hangs on (`watched`) with a fingerprint of its contents, read after the run, and how its runs ended. It is never the output, which may differ between two runs of the same files (a duration). So an agent that changes a file is judged again, and one that changes nothing is not blocked twice; a linter that corrects files itself is judged by what it left. A missing program is one state whatever changed.
  - **The blocks in a row are counted for each linter** (`countLinter`, by `blockAnswer` of [the stop checks](session.md)). One that has blocked three times is let through at its fourth new state, with a note that names it and holds what it reports, and is quiet until it has passed once; the others still hold the turn. One lasting failure, such as a program nobody can install, therefore silences no other linter.
  - A block shows what every linter reports that still holds the turn, also one that repeats the state it blocked for, and names each that was let through.
  - A pass replaces the record of the blocks, and a stop at which the linter takes no changed file any more removes it.
- **A linter that passed is not run again on the same files** (`hasPassed`). Its record then holds what it passed on (`lintedSubject`: the state above without the endings), and a stop at which that is the same runs nothing for it. A failed linter runs at every stop.
  - What its result hangs on is every changed file its `glob` or its `rerunOn` takes, a deleted one too, in one order, so a commit that only moves a file from untracked to tracked runs nothing again. `rerunOn` names what a linter reads without being given it: a header, its configuration, a lockfile. It starts no linter by itself. Without it, a clang-tidy that passed would let a broken header through. Every Preset has its own (`LINTER_PRESETS`), and `biome`, `eslint` and `oxlint`, whose rules may read any file, take every changed file.
  - Git shows no change of a file it ignores, such as a compile database or what a build writes, so a file that `rerunOn` names outright (`namedFiles`) is read from the disk at every stop, changed or not, and one that is not there is a state too. That is a glob without a wildcard, braces or an escape (`build/compile_commands.json`), or one with none but a leading `**/`, whose name is looked up in the folders of the files the linter takes and those above, up to the Policy's folder, where a tool looks for its configuration. Any other glob takes the changed files alone, since what it names on the disk only a walk would tell: `**/*` never reads `node_modules`.
  - A linter without `{files}` is remembered the same way, so its `glob` and `rerunOn` must name every file that can change its result.
  - A pass during which one of these files changed is not remembered: a linter that corrects what it can runs once more, on what it left.
  - There is no option to turn this off: a command that has to run at every stop is a `stop-command`.
- **The linters share the time of the entry**, `CHECK_TIMEOUT` (5 minutes, `stop-command`'s too) unless it sets `timeoutMillis`, less what the check keeps to answer (`commandsTime`: 5 seconds, or half of a time too short for that), so the check itself says what did not finish before the dispatcher stops it. No linter has a deadline of its own: each runs in the time left (`runInTimeLeft`, as the command of `stop-command` does), and none starts once that is zero.
  - When the time is up, the running linter is stopped and named with how long it had, and each that has not started is named too (`unfinishedProblem`). What the others ended with stands: their findings are in the same answer, and their records are kept. A linter in batches keeps the findings of the batches that ended.
  - A linter that did not finish is an objection like any other: its state holds that it did not end, so it blocks once for it and counts as one of the three in a row, and findings it reports later are a new state. Its record is `Unfinished`, by which it runs after the others at the next stop (`slowestLast`): a linter that hangs would else keep the ones behind it from ever running.
- **It fails closed**: a git that cannot read the folder blocks the stop with the problem. With `failMode: 'open'` a linter that only did not finish holds no turn and is no block in a row; a note names it (`notes`). Findings, a missing program and a broken linter hold the turn either way.
- **`harness-kit explain`** runs the linters of a stop it is given, since their result is the Decision.

What it still gets wrong: a stop that changed only headers runs no `clang-tidy`; a linter that passed does not run again after a new version of the tool, nor after a change to an ignored file that no `rerunOn` names outright; a linter without `{files}` that fails on something outside its `glob` and `rerunOn` blocks once and is not judged again until a file these take changes; a whole-folder linter reports problems that were there before the session; a finding that two batches of one linter report is shown for each, since a batch is a report of its own; and what a linter wrote before its time was up is not shown.

## Where a new part of a linter goes

- **Another Preset** is a row of `LINTER_PRESETS` with its name in `LinterPresetNameSchema`: a `Linter`, which is a `ProjectTool` with the name of its finding shape, or none, in `findingsExitCodes` the codes its documentation or source gives for findings, in `rerunOn` every file it reads without being given it, and in `needs` what the project must have for it that `whenFiles` does not say. The description of the option `preset`, the generated reference and the check of the names the docs give follow from the table. What a formatter Preset of the same tool or ecosystem shares goes into `tool-ecosystems.ts`. Run its command once against the real tool, and test it through the Policy with a stand-in program: what it takes, where it is skipped, and what a missing program says.
- **Another way to name a linter** is a member of the `linters` list's schema (`LintOnStopOptionsSchema`), turned into a `Linter` by `linterOf`, as `formatterOf` does for `format-on-edit`.
- **How another linter prints its findings** is an entry of `FINDING_READERS` with its name in `FindingReaderNameSchema`; the description of the option `findings` is made from the table. Test it on recorded output of the real tool, as `clang-tidy` is.
- **How a linter's output reads** is decided in one place, `saidOf` in `lint-problem.ts`.
- **What every tool of a project shares** goes into `src/features/project-tool/`, and what every stop check of the change shares into `src/features/scoped-check/`. Neither names a Policy.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                                 | Where                        |
| ------------------------------------ | ---------------------------- |
| `lint-on-stop`                       | `src/features/lint/`         |
| What any tool of the project shares  | `src/features/project-tool/` |
| What a stop check of a change shares | `src/features/scoped-check/` |
| The tests                            | `tests/features/lint/`       |

### Files named on this page

| Symbol                    | File                                                 |
| ------------------------- | ---------------------------------------------------- |
| `BUILT_IN_CONSTRUCTORS`   | `src/features/config/model/built-in-constructors.ts` |
| `LintOnStopOptionsSchema` | `src/features/lint/model/lint-on-stop-options.ts`    |
| `lintOnStopRule`          | `src/features/lint/lib/lint-on-stop-rule.ts`         |
| `plannedLinters`          | `src/features/lint/lib/lint-on-stop.ts`              |
| `Linter`, `linterRuns`    | `src/features/lint/model/linter.ts`                  |
| `linterOf`                | `src/features/lint/model/configured-linter.ts`       |
| `LINTER_PRESETS`          | `src/features/lint/model/linter-presets.ts`          |
| `LinterPresetNameSchema`  | `src/features/lint/model/linter-presets.ts`          |
| What presets share        | `src/features/project-tool/model/tool-ecosystems.ts` |
| `FINDING_READERS`         | `src/features/lint/model/finding-readers.ts`         |
| `FindingReaderNameSchema` | `src/features/lint/model/finding-readers.ts`         |
| `foldFindings`            | `src/features/lint/model/finding-folding.ts`         |
| `uncheckedFiles`          | `src/features/lint/model/unchecked-files.ts`         |
| `LintProblem`             | `src/features/lint/model/lint-problem.ts`            |
| `failedProblem`           | `src/features/lint/model/lint-problem.ts`            |
| `namedFiles`              | `src/features/lint/model/named-files.ts`             |
| `lintedSubject`           | `src/features/lint/model/lint-subject.ts`            |
| `linterState`             | `src/features/lint/model/lint-subject.ts`            |
| `LinterRecord`            | `src/features/lint/model/linter-record.ts`           |
| `hasPassed`               | `src/features/lint/model/linter-record.ts`           |
| `countLinter`             | `src/features/lint/model/linter-record.ts`           |
| `judgeLinter`             | `src/features/lint/lib/judged-linter.ts`             |
| `lintAnswer`              | `src/features/lint/model/lint-answer.ts`             |
| `ProjectTool`             | `src/features/project-tool/model/project-tool.ts`    |
| `runsIn`                  | `src/features/project-tool/lib/tool-command.ts`      |
| `toolProcess`             | `src/features/project-tool/api/tool-process.ts`      |
| `missingProgramText`      | `src/features/project-tool/model/missing-program.ts` |
| `formatterOf`             | `src/features/format/model/configured-formatter.ts`  |
| `stopDiffBase`            | `src/features/scoped-check/lib/check-scope.ts`       |
| `stopChanges`             | `src/features/scoped-check/lib/check-scope.ts`       |
| `limitOutput`             | `src/features/scoped-check/model/output-limit.ts`    |
| `CHECK_TIMEOUT`           | `src/features/scoped-check/model/check-timeout.ts`   |
| `commandsTime`            | `src/features/scoped-check/model/check-timeout.ts`   |
| `runInTimeLeft`           | `src/features/scoped-check/api/check-process.ts`     |
| `scopedStopAnswer`        | `src/features/session/lib/stop-check.ts`             |
| `regularFileWithin`       | `src/shared/api/folder-files.ts`                     |
