# Linting

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** `lint-on-stop` runs the project's linters when the agent ends its turn, each on the changed files it takes, and blocks the stop with everything they found. A linter is data, as a formatter is, and stands on the same primitives ([ADR 0045](../../../docs/adr/0045-linters-are-data-on-the-primitives-of-formatters.md)).

## The changed files are linted when a turn ends

The constructor `lint-on-stop` (its rule `lint-on-stop-rule.ts`, listed in `BUILT_IN_CONSTRUCTORS`) is a stop check on `scopedStopCheck` ([Session state](session.md)): `{ "use": "lint-on-stop", "id": "lint", "options": { "linters": [{ "glob": "**/*.ts", "run": ["node_modules/.bin/eslint", "{files}"], "missingHint": "run {install}" }, { "glob": "**/*.ts", "run": ["node_modules/.bin/tsc", "--noEmit"], "findings": "tsc" }], "diffBase": ["session-start", { "mergeBase": "origin/main" }], "output": { "maxLines": 120, "maxLineChars": 300 }, "when": "touched" } }`, only `linters` required.

- **What changed** is what `stop-command` judges (`stopDiffBase`, `stopChanges`): committed since the first of `diffBase` git finds, plus uncommitted, plus untracked, relative to the folder the Policy works in. Where git finds no base, the changes since `HEAD` count.
- **Which linters run** (`plannedLinters`): in the order written, each whose `glob` takes a changed file and whose `whenFile` the folder holds, one name or several of which any one will do (`runsIn`). All of them run, one after another, whichever fail, so one answer holds every finding. A stop where none takes a file passes without running anything.
- **A linter's command** is a program and its arguments, run without a shell by `toolProcess`, in the folder, with the hook's `PATH`. The argument `{files}` stands for the files the linter takes, each an argument of its own; `{diff_base}` anywhere in another argument is the commit. `{files}` as the program or inside a longer word is refused where the configuration is decoded, since it would never be filled.
  - Only a regular file that still exists inside the folder is passed (`regularFileWithin`): a deleted file, a submodule and a link out of the folder are not. A path that starts with a dash or an `@` is passed behind `./` (`fileArgument`), so no linter reads it as an option or as a response file, a file of more arguments. A formatter needs no such guard: its `{file}` is an absolute path.
  - A list whose names take more than 128 KiB is linted in batches (`linterRuns`), each its own run, all of them even after one fails.
  - It is judged when it exits (`runProcessUntilExit` of `@microeinhundert/effect-kit`): a daemon it leaves running, which holds its output open, does not hold the stop. What it leaves in its own process group is stopped, as after every command the kit runs.
  - A command without `{files}` runs once when a file its `glob` takes changed. There a deleted file counts too, since a deletion can break what is left (a type check).
- **Presets** (`{ "preset": … }`, whose `glob` and `whenFile` an entry may replace) are the rows of `LINTER_PRESETS`, each command from the [research note](../../../docs/research/linter-commands.md), which says why each flag is there. None corrects a file, and a changed file the project tells the tool to ignore fails none of them.
  - `rubocop` and `standardrb` run behind `bundle exec` where a `Gemfile.lock` is (`wrapIf`), and `rubocop`, `standardrb` and `ruff` need a flag to leave an excluded file alone when it is named on their command line. `ruff` and `standardrb` turn off a fix the project's configuration turns on; RuboCop has no flag for that.
  - `go-vet` and `tsc` name no file, so each runs once for the folder when a file its `glob` takes changed. `tsc` checks nothing where `tsconfig.json` only lists `references`: such a project writes the linter out with `-b`.
  - `biome`, `eslint` and `oxlint` take every file, since each knows itself which it reads, and pass on warnings alone, as a project grades its rules by severity. To fail on them, a project writes the linter out.
  - `biome` and `rubocop` are skipped without one of the names their tool reads its configuration from (`BIOME_MARKERS`, `RUBOCOP_MARKERS`). `eslint`, `oxlint` and `ruff` need no file: a skip would hide a project whose configuration has a name the kit does not know, and ESLint exits with 2 where it finds none.
  - `clang-tidy` runs `clang-tidy --quiet --use-color=false --warnings-as-errors=* {files}` on C, C++ and Objective-C sources where `.clang-tidy` is, with the finding shape `clang-tidy`. It takes no header, since a header is no translation unit: it is checked through the sources that include it. clang-tidy finds the compile database itself, in the folder of a source or above; a project that keeps it in a build folder, or grades its checks with `WarningsAsErrors`, writes the linter out.
- **The answer** (`lintObjection`): a linter passes with exit code 0, unless what it wrote says that it left a file unchecked (`uncheckedFiles`). Anything else is a problem (`LintProblem`): a failed run with its command, exit code and output; a run a signal ended or that could not be started; a missing program with its hint (`missingProgramText`). A command longer than 20 words is cut in the message. Each output, standard error after standard output, is shortened by `limitOutput` with the options' limits; the whole of them, each below its command, is kept in the session state entry `stop-output/<id>.log`, which the message names and a pass removes.
- **A finding is shown once** where the linter names its finding shape with `findings`; a linter with none has every line shown. `FINDING_READERS` holds a reader for each shape, by the shape's name.
  - A reader says what makes two findings the same one (`identity`, read from the line a finding starts with), which lines belong to the finding above them (`continues`), and what is said after the first line of a finding that stands for repeats (`mark`). `foldFindings` keeps the first of the same findings with its lines and drops the others with theirs; the log keeps them all.
  - `tsc` compares the message alone, so one message at 17 places is one finding with `[+16 more locations, same message]`, and one at two places has `[+1 more location, same message]` (`countedNoun`). `clang-tidy` compares the whole first line, its place included: units that reach a header by different relative paths, or that `run-clang-tidy` lints apart, report the same place again. The notes below may differ from unit to unit; the first one's are kept.
  - The prefix a task runner writes before each line (`web:lint: `) is split off first. Its last part is never a number, or `include/shared.h:4:10: ` would be read as one and what is left would be no finding to fold. Lines of several tasks may come in turns, so what is dropped is tracked for each task.
  - Folding changes what the agent reads and nothing else: the state below never holds an output.
  - **A file left unchecked** is the second thing a reader knows of a linter's output (`unchecked`: the line that says so, and what to do about it). clang-tidy exits with 0 where its compile database is empty and prints `Skipping <file>. Compile command not found.` for each source, and it has no option that fails then ([the research note](../../../docs/research/linter-commands.md#the-compile-database)). A database that lists other sources serves a new one too, and one that is missing or broken has clang-tidy check without flags, so neither skips a source.
- **It blocks once per state** as every stop check does. The state of a problem (`runState`) is how the run ended, the folder, the linter's command as written and each file it took with a fingerprint of its contents, read after the run. It is never the output, which may differ between two runs of the same files (a duration). So an agent that changes a file is judged again, and one that changes nothing is not blocked twice; a linter that corrects files itself is judged by what it left. A missing program is one state whatever changed.
- **It fails closed** under `CHECK_TIMEOUT` (5 minutes, `stop-command`'s too): linters still running then, and a git that cannot read the folder, block the stop with the problem. A linter has no deadline of its own.
- **`harness-kit explain`** runs the linters of a stop it is given, since their result is the Decision.

What it still gets wrong: a stop that changed only headers runs no `clang-tidy`; a linter without `{files}` that fails on something outside its `glob` blocks once and is not judged again until a file it takes changes; a whole-folder linter reports problems that were there before the session; a finding that two batches of one linter report is shown for each, since a batch is a report of its own; and when the time of the Policy is up, what the linters before the slow one found is lost, and the next stop runs them all again, as `stop-command` does.

## Where a new part of a linter goes

- **Another Preset** is a row of `LINTER_PRESETS` with its name in `LinterPresetNameSchema`: a `Linter`, which is a `ProjectTool` with the name of its finding shape, or none. The description of the option `preset`, the generated reference and the check of the names the docs give follow from the table. What a formatter Preset of the same tool or ecosystem shares goes into `tool-ecosystems.ts`. Run its command once against the real tool, and test it through the Policy with a stand-in program: what it takes, where it is skipped, and what a missing program says.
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
| `LintProblem`, `runState` | `src/features/lint/model/lint-problem.ts`            |
| `lintObjection`           | `src/features/lint/model/lint-objection.ts`          |
| `ProjectTool`             | `src/features/project-tool/model/project-tool.ts`    |
| `runsIn`                  | `src/features/project-tool/lib/tool-command.ts`      |
| `toolProcess`             | `src/features/project-tool/api/tool-process.ts`      |
| `missingProgramText`      | `src/features/project-tool/model/missing-program.ts` |
| `formatterOf`             | `src/features/format/model/configured-formatter.ts`  |
| `stopDiffBase`            | `src/features/scoped-check/lib/check-scope.ts`       |
| `stopChanges`             | `src/features/scoped-check/lib/check-scope.ts`       |
| `limitOutput`             | `src/features/scoped-check/model/output-limit.ts`    |
| `CHECK_TIMEOUT`           | `src/features/scoped-check/model/check-timeout.ts`   |
| `scopedStopCheck`         | `src/features/session/lib/stop-check.ts`             |
| `regularFileWithin`       | `src/shared/api/folder-files.ts`                     |
